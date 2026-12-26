// Reads the text that the C++ program printed, so that the page can draw it.
// Nothing is scheduled here.
const POLICIES = { priority: 'Highest priority first', deadline: 'Earliest deadline first' };

function read(text) {
  if (text.startsWith('ERROR: ')) return { error: text.slice(7).trim(), line: Number((text.match(/ line (\d+)/) || [])[1]) };
  const number = pattern => Number((text.match(pattern) || [])[1] || 0);
  const [top, ...parts] = text.split(/\n\n(?=Highest|Earliest)/);

  // "  sensor: priority 2, deadline 5, duration 2, every 5, from 3"
  const tasks = [...top.matchAll(/^  (\w+): priority (\d+), deadline (\d+)(?:, duration (\d+))?(?:, every (\d+))?(?:, from (\d+))?$/gm)]
    .map(([, name, ...n]) => { const [priority, deadline, duration, period, start] = n.map(x => Number(x || 0)); return { name, priority, deadline, duration, period, start }; });
  const use = number(/need ([\d.]+)% of the processor/), plans = {};

  parts.forEach((part, k) => {
    const find = name => tasks.findIndex(t => t.name === name);
    // "  2-5  motor #1"
    const slots = [...part.matchAll(/^  (\d+)-(\d+)  (\w+)(?: #(\d+))?$/gm)].map(([, start, end, name, run]) => {
      const task = find(name), t = tasks[task], nth = Number(run || 1);
      const ready = t.start + (nth - 1) * t.period;
      return { task, run: nth, start: Number(start), end: Number(end), ready, deadline: ready + t.deadline };
    });
    // "  LATE: motor #1 was due at 7 and finished at 8"
    const late = [...part.matchAll(/^  LATE: (\w+)(?: #(\d+))? was due at (\d+) and finished at (\d+)$/gm)]
      .map(([, name, run, deadline, finish]) => ({ name: run ? `${name} #${run}` : name, task: find(name), number: Number(run || 1), deadline: Number(deadline), finish: Number(finish) }));
    const [, lateCount, runCount] = (part.match(/(\d+) of (\d+) run\(s\) are late/) || [0, 0, 0]).map(Number);
    const finish = (task, run) => Math.max(...slots.filter(s => s.task === task && s.run === run).map(s => s.end));
    plans[Object.keys(POLICIES)[k]] = {
      slots, late, lateCount, runCount, use, finish,
      order: [...part.matchAll(/^  \d+\. (\w+)$/gm)].map(m => m[1]),
      end: Number((part.match(/0 to (\d+), each mark/) || [])[1] || 0),
      more: /\.\.\. and \d+ more/.test(part),
      isCut: part.includes('Only the first part was checked'),
    };
  });
  return { tasks, use, plans };
}

// The moments when the scheduler had to choose, for the animation: when a run is ready, and when one gets the processor
function decisions(tasks, { slots }) {
  const runs = [];
  for (const s of slots) if (!runs.some(r => r.task === s.task && r.number === s.run)) runs.push({ task: s.task, number: s.run, ready: s.ready, deadline: s.deadline });
  const times = [...new Set([...slots.map(s => s.start), ...runs.map(r => r.ready)])].sort((a, b) => a - b);
  return times.flatMap((now, i) => {
    const slot = slots.find(s => s.start <= now && now < s.end);
    if (!slot) return [];
    const done = r => slots.filter(s => s.task === r.task && s.run === r.number).reduce((sum, s) => sum + Math.max(0, Math.min(s.end, now) - s.start), 0);
    const waiting = runs.filter(r => r.ready <= now).map(r => ({ ...r, left: tasks[r.task].duration - done(r) })).filter(r => r.left > 0);
    return [{ now, until: Math.min(slot.end, times[i + 1] ?? Infinity), waiting, best: waiting.find(r => r.task === slot.task && r.number === slot.run) }];
  });
}
