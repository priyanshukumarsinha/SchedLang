const OFFLINE = 'The server did not answer. Please try again.';

// The lines of an answer that the home page explains, and what they mean
const ANSWER = [
  [/^The repeating tasks need/, 'How busy the processor is. Above 100%, something is always late.'],
  [/^  \d+-\d+  video #1/, 'The first run of video has the processor from 0 to 8.'],
  [/^  steering \|/, 'One row for each task. A # is where it runs.'],
  [/^  LATE: steering #1/, 'This is what you came for.'],
  [/^  Every deadline is met/, 'The same tasks, with the earliest deadline first. Now nobody is late.'],
];

{
const $ = id => document.getElementById(id);
const missed = read(OUTPUT.missed);

// ---- One row for each task. A run that passes its deadline turns pink from that moment
function gantt(tasks, slots, to, extra = {}) {
  const x = t => (t / to * 100).toFixed(3) + '%';
  const part = (s, a, b, late, label) => `<i class="${late ? 'late ' : ''}${s.fresh ? 'fresh ' : ''}${s.again ? 'again' : ''}" style="left:${x(a)};width:${x(b - a)}" title="${tasks[s.task].name}, run ${s.run}: ${s.start} to ${s.end}, due at ${s.deadline}">${(b - a) / to > .035 && label ? s.run : ''}</i>`;
  const rows = tasks.map((t, i) => {
    const blocks = slots.filter(s => s.task === i && s.start < to).map(s => ({ ...s, stop: Math.min(s.end, to) })).map(s => {
      const cut = Math.min(Math.max(s.deadline, s.start), s.stop);
      return (cut > s.start ? part(s, s.start, cut, false, t.period) : '') + (s.stop > cut ? part(s, cut, s.stop, true, false) : '');
    }).join('');
    const due = (extra.due || []).filter(d => d.task === i).map(d => `<u style="left:${x(d.at)}"></u>`).join('');
    return `<div class="row"><b title="${t.name}">${t.name}</b><div class="track">${blocks}${due}</div></div>`;
  }).join('');
  let step = 1;
  for (const s of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 1e5, 2e5, 5e5, 1e6]) { step = s; if (to / s <= 9) break; }
  let axis = '';
  for (let t = 0; t <= to * .985; t += step) axis += `<span style="left:${x(t)}">${t.toLocaleString('en-IN')}</span>`;
  return `<div class="gantt">${rows}<div class="axis">${axis}</div>${extra.now === undefined ? '' : `<div style="position:absolute;inset:0 0 0 var(--names,78px);pointer-events:none"><div class="clock" style="left:${x(extra.now)}"></div></div>`}</div>`;
}

// ---- Home page: the first 15 units of the real answer
{
  const P = missed.plans.priority, D = missed.plans.deadline, due = [{ task: 1, at: 7 }];
  $('duo').innerHTML = `<div><h2>Highest priority first <span class="hot" style="color:var(--hot-text)">motor was due at 7 and finishes at 8</span></h2>${gantt(missed.tasks, P.slots, 15, { due })}</div>
  <div><h2>Earliest deadline first <span>the same tasks, and nobody is late</span></h2>${gantt(missed.tasks, D.slots, 15, { due })}</div>`;
  $('mini').innerHTML = gantt(missed.tasks, P.slots, 12).replace(/<b title[^/]*<\/b>/g, '<b></b>');
  const xy = read(OUTPUT.pattern).tasks, one = read(OUTPUT.pattern).plans.deadline.slots;
  $('pattern').innerHTML = gantt(xy, [...one, ...one.map(s => ({ ...s, start: s.start + 6, end: s.end + 6, deadline: s.deadline + 6, run: s.run + 6 / xy[s.task].period, again: true }))], 12, { now: 6 });
}

// ---- The files. The editor changes them, and both terminals read them
const files = { ...EXAMPLES };
const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isBad = line => /^ERROR|^\s+LATE|are late\.$|more than there is/.test(line);

// What the C++ program prints for a file. It already answered the examples, so only a changed file goes to the server
async function schedlang(code) {
  const known = Object.keys(PROGRAMS).find(k => PROGRAMS[k] === code);
  if (known) return OUTPUT[known];
  const reply = await fetch('/api/schedlang', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: code });
  const text = await reply.text();
  if (reply.headers.get('X-SchedLang') !== 'yes') throw new Error('not an answer from SchedLang');
  return text;
}

// ---- A terminal. schedlang is the real program. ls, cat, clear and help are small copies, so that you can look around
function terminal(box, answered = () => {}) {
  box.innerHTML = `<div role="log" aria-label="Terminal"></div><form><b aria-hidden="true">$</b><input aria-label="Type a command" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" enterkeyhint="go"></form>`;
  const [log, form] = box.children, input = form.querySelector('input'), past = [];
  let busy = false, at = 0;
  const wait = ms => new Promise(done => setTimeout(done, still ? 0 : ms));

  const print = async text => {
    for (const line of text.replace(/\n$/, '').split('\n')) {
      log.append(el('div', isBad(line) ? 'bad' : '', line || ' '));
      box.scrollTop = box.scrollHeight;
      if (!still) await wait(14);
    }
  };
  const COMMANDS = {
    help: () => 'schedlang <file.slang>   when each task runs, and which one is late\nls                       the files here\ncat <file>               what is in a file\nclear                    an empty screen',
    ls: () => Object.keys(files).join('\n'),
    cat: name => !name ? 'cat: which file?' : files[name] ?? `cat: ${name}: No such file or directory`,
    clear: () => { log.textContent = ''; },
    async schedlang(...names) {
      if (names.length !== 1) return 'Usage: schedlang <file.slang>';
      const [name] = names;
      if (files[name] === undefined) return `ERROR: could not open ${name}`;
      const code = files[name];
      try {
        const text = await schedlang(code);
        answered(name, code, text);
        return text;
      } catch { return OFFLINE; }
    },
  };
  async function run(command) {
    if (busy) return;
    busy = true; form.hidden = true;
    const line = el('div', 'typed', command);
    line.prepend(el('b', '', '$ '));
    log.append(line);
    box.scrollTop = box.scrollHeight;
    const [name = '', ...rest] = command.trim().split(/\s+/);
    if (name) {
      if (past[past.length - 1] !== command) past.push(command);
      const tool = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : () => `${name}: command not found. Type help to see what works here.`;
      const text = await tool(...rest);
      if (text) await print(text);
    }
    at = past.length; busy = false; form.hidden = false;
    box.scrollTop = box.scrollHeight;
  }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const command = input.value;
    input.value = '';
    await run(command);
    input.focus({ preventScroll: true });
  });
  input.addEventListener('keydown', e => {
    // Up and down walk through earlier commands, and Tab finishes a name
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      at = Math.min(past.length, Math.max(0, at + (e.key === 'ArrowUp' ? -1 : 1)));
      input.value = past[at] ?? '';
    } else if (e.key === 'Tab' && !e.shiftKey && input.value) {
      const words = input.value.split(' '), last = words.pop();
      const found = (words.length ? Object.keys(files) : Object.keys(COMMANDS)).filter(n => last && n.startsWith(last));
      if (found.length !== 1) return;
      e.preventDefault();
      input.value = [...words, found[0]].join(' ') + (words.length ? '' : ' ');
    }
  });
  // It may have printed while its page was closed, so it goes to the end when it is first seen
  new IntersectionObserver(([e], seen) => { if (e.isIntersecting) { box.scrollTop = box.scrollHeight; seen.disconnect(); } }).observe(box);
  // A click anywhere goes to the prompt, unless some text was selected
  box.addEventListener('click', () => { if (!String(getSelection())) input.focus({ preventScroll: true }); });
  return {
    run,
    // Types a command letter by letter, unless the visitor starts to type first
    async type(command) {
      for (let i = 1; i <= command.length; i++) {
        if (input.value !== command.slice(0, i - 1) || busy) return;
        input.value = command.slice(0, i);
        await wait(55);
      }
      if (input.value !== command) return;
      await wait(300);
      if (input.value === command) { input.value = ''; run(command); }
    },
  };
}

// ---- Home page: the first run, and what its lines mean. They are taken from the real answer
{
  const demo = terminal($('demo'));
  if (still) demo.run('schedlang drone.slang'); else setTimeout(() => demo.type('schedlang drone.slang'), 700);

  $('infile').textContent = EXAMPLES['drone.slang'].trim();
  const lines = OUTPUT.videoFirst.split('\n');
  $('answer').innerHTML = ANSWER.map(([find, meaning]) => {
    const line = lines.find(l => find.test(l));
    return `<div><dt${isBad(line) ? ' class="hot"' : ''}>${line.trim()}</dt><dd>${meaning}</dd></div>`;
  }).join('');
}

// ---- Terminal page: a file on one side, the terminal on the other, and the last answer as a picture below
{
  const code = $('code'), out = $('out'), lines = $('lines'), pick = $('example'), button = $('run');
  const number = bad => lines.innerHTML = code.value.split('\n').map((_, i) => `<li${i + 1 === bad ? ' class="bad"' : ''}>${i + 1}</li>`).join('');
  pick.innerHTML = Object.keys(files).map(n => `<option>${n}</option>`).join('');

  function drawPlan(tasks, plan, title) {
    const box = el('div', '', '');
    box.append(el('h3', '', title));
    if (plan.order.length) { box.append(el('p', '', plan.order.join(', then '))); return box; }
    const to = plan.more ? plan.slots[plan.slots.length - 1].end : plan.end;
    box.insertAdjacentHTML('beforeend', gantt(tasks, plan.slots, to));
    if (plan.more) box.append(el('p', 'mute small', `The picture shows the first ${to} of ${plan.end}.`));
    return box;
  }

  const term = terminal($('terminal'), (name, sent, text) => {
    const { error, line, tasks, plans } = read(text);
    if (name === pick.value && sent === code.value) { number(line); lines.scrollTop = code.scrollTop; }
    out.textContent = '';
    $('drawn').hidden = Boolean(error) || !tasks.length;
    if (!$('drawn').hidden) for (const p in POLICIES) out.append(drawPlan(tasks, plans[p], POLICIES[p]));
  });
  const run = () => term.run(`schedlang ${pick.value}`);
  const load = () => { code.value = files[pick.value]; code.scrollTop = 0; number(); $('command').textContent = `schedlang ${pick.value}`; };

  code.addEventListener('input', () => { files[pick.value] = code.value; number(); });
  code.addEventListener('scroll', () => lines.scrollTop = code.scrollTop);
  code.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } });
  button.addEventListener('click', run);
  pick.addEventListener('change', () => { load(); run(); });
  $('reset').addEventListener('click', () => { files[pick.value] = EXAMPLES[pick.value]; load(); });
  load(); run();
}

// ---- A small player: play, pause and step. Starts by itself when it comes into view
function player(figure, frames, draw, ms) {
  let at = 0, timer = 0, started = false;
  const bar = document.createElement('div');
  bar.className = 'bar play';
  bar.innerHTML = '<button></button><button aria-label="Step back">Back</button><button aria-label="Step forward">Next</button><span class="n"></span>';
  figure.append(bar);
  const [play, back, next, count] = bar.children;
  const show = () => {
    draw(at);
    play.textContent = timer ? 'Pause' : at === frames() - 1 ? 'Play again' : 'Play';
    back.disabled = at === 0; next.disabled = at === frames() - 1;
    count.textContent = `${at + 1} of ${frames()}`;
  };
  const stop = () => { clearInterval(timer); timer = 0; };
  const go = () => { stop(); timer = setInterval(() => { if (at < frames() - 1) at++; if (at === frames() - 1) stop(); show(); }, ms); };
  play.onclick = () => { started = true; if (timer) stop(); else { if (at === frames() - 1) at = 0; go(); } show(); };
  back.onclick = () => { started = true; stop(); at--; show(); };
  next.onclick = () => { started = true; stop(); at++; show(); };
  show();
  if (!still) {
    const seen = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !started) { started = true; go(); show(); }
      else if (!e.isIntersecting && timer) { stop(); show(); }
    }, { threshold: .55 });
    seen.observe(figure);
  }
  return { restart() { at = 0; started = true; still ? stop() : go(); show(); } };
}

// ---- Lexer
{
  const text = 'task motor { priority = 1; }';
  const tokens = [...text.matchAll(/\w+|[={};]/g)].map(m => ({ lexeme: m[0], col: m.index + 1, from: m.index, to: m.index + m[0].length }));
  const kind = t => ({ task: 'keyword', priority: 'keyword', motor: 'name', 1: 'number' })[t.lexeme] || 'symbol';
  $('tape').innerHTML = [...text].map(c => `<span>${c}</span>`).join('');
  const cells = $('tape').children;
  player($('lexer'), () => text.length + 1, i => {
    const cur = tokens.find(t => i >= t.from && i < t.to);
    [...cells].forEach((c, k) => c.className = cur && k >= cur.from && k <= i ? 'cur' : k <= i ? 'read' : '');
    const done = tokens.filter(t => t.to <= i + 1);
    $('lexchips').innerHTML = done.map(t => `<span class="chip${t.to === i + 1 ? ' new' : ''}">${t.lexeme}<small>${kind(t)}, 1:${t.col}</small></span>`).join('');
    $('lexsay').textContent = i === text.length ? `The end. ${text.length} letters and spaces became ${tokens.length} tokens.`
      : !cur ? 'A space. It is skipped.'
      : i + 1 < cur.to ? `So far: "${text.slice(cur.from, i + 1)}". The next one also fits, so keep reading.`
      : kind(cur) === 'symbol' ? `"${cur.lexeme}" stands alone. It is a token at once.`
      : `"${cur.lexeme}" is complete. It is a ${kind(cur)}.`;
  }, 420);
}

// ---- Parser
{
  const D = ['parseProgram', 'parseTaskDecl'], P = [...D, 'parseTaskBody', 'parseProperty'];
  const S = [
    ['task', D, 0, 'The file must start with "task", or be empty. It does, so a task begins.'],
    ['motor', D, 1, 'A task needs a name. "motor" goes into the tree.'],
    ['{', D, 1, 'The body must open with "{". It does.'],
    ['priority', P, 1, 'This is a property name, so parseTaskBody calls parseProperty.'],
    ['=', P, 1, 'After the name comes "=".'],
    ['1', P, 1, 'Then a number.'],
    [';', P, 2, 'The ";" ends the property. It goes into the tree.'],
    ['deadline', P, 2, 'Another property name, so parseProperty is called again.'],
    ['=', P, 2, 'After the name comes "=".'],
    ['7', P, 2, 'Then a number.'],
    [';', P, 3, 'The second property goes into the tree.'],
    ['}', D, 3, 'A "}" is not a property, so the body is finished and parseTaskDecl closes the task.'],
    ['end', ['parseProgram'], 3, 'Nothing is left. The tree is ready for the rule checks.'],
  ];
  const box = (x, y, w, text, on) => `<rect x="${x}" y="${y}" width="${w}" height="36" rx="5" fill="${on ? 'var(--block)' : 'var(--panel)'}"/><text class="m" x="${x + w / 2}" y="${y + 23}" text-anchor="middle"${on ? ' style="fill:var(--on)"' : ''}>${text}</text>`;
  const line = d => `<path d="${d}" stroke="var(--ink)" stroke-width="2" fill="none"/>`;
  player($('parser'), () => S.length, i => {
    const [, calls, size, say] = S[i];
    $('ptokens').innerHTML = S.map((s, k) => `<span class="chip${k === i ? ' next' : k < i ? ' done' : ''}">${s[0]}</span>`).join('');
    $('pstack').innerHTML = calls.map((c, k) => `<code${k === calls.length - 1 ? ' class="on"' : ''}>${c}</code>`).join('');
    $('ptree').innerHTML = (size > 0 ? line('M200 34 V72') : '') + (size > 1 ? line('M200 100 L100 138') : '') + (size > 2 ? line('M200 100 L300 138') : '')
      + box(145, 2, 110, 'program', false) + (size > 0 ? box(150, 70, 100, 'motor', true) : '') + (size > 1 ? box(38, 136, 124, 'priority = 1', false) : '') + (size > 2 ? box(238, 136, 124, 'deadline = 7', false) : '');
    $('psay').textContent = say;
  }, 1700);
}

// ---- Scheduler
{
  let policy = 'priority';
  const plans = {};
  for (const p in POLICIES) plans[p] = decisions(missed.tasks, missed.plans[p]).filter(s => s.now < 14);
  const label = r => `${missed.tasks[r.task].name} #${r.number}`;
  const why = s => {
    const others = s.waiting.filter(r => r.task !== s.best.task || r.number !== s.best.number);
    if (!others.length) return 'It is the only one waiting.';
    const o = others[0];
    return policy === 'priority' ? `Its priority is ${missed.tasks[s.best.task].priority}, and ${label(o)} has ${missed.tasks[o.task].priority}.` : `It is due at ${s.best.deadline}, and ${label(o)} at ${o.deadline}.`;
  };
  const film = player($('sched'), () => plans[policy].length, i => {
    const steps = plans[policy], s = steps[i];
    const slots = steps.slice(0, i + 1).map((q, k) => ({ task: q.best.task, run: q.best.number, start: q.now, end: q.until, deadline: q.best.deadline, fresh: k === i }));
    $('schart').innerHTML = gantt(missed.tasks, slots, 16, { now: s.now, due: i > 1 ? [{ task: 1, at: 7 }] : [] });
    $('swait').innerHTML = '<b class="small">Waiting</b>' + s.waiting.map(r => `<span class="chip${r.task === s.best.task && r.number === s.best.number ? ' next' : ''}">${label(r)}<small>${r.left} left, due at ${r.deadline}</small></span>`).join('');
    const ends = s.best.left === s.until - s.now, late = ends && s.until > s.best.deadline;
    $('ssay').innerHTML = `<b>Clock at ${s.now}.</b> ${label(s.best)} runs until ${s.until}. ${why(s)} ` + (late ? `<b class="hot">It finishes at ${s.until}, after its deadline at ${s.best.deadline}.</b>` : ends ? 'It finishes.' : 'Then a new run is ready, so it is time to decide again.');
  }, 2300);
  const set = p => { policy = p; $('byP').setAttribute('aria-pressed', p === 'priority'); $('byD').setAttribute('aria-pressed', p === 'deadline'); film.restart(); };
  $('byP').onclick = () => set('priority');
  $('byD').onclick = () => set('deadline');
}

// ---- Use cases: a small film for each one. The clock and the timeline come from the scheduler
{
  const part = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const ease = x => x * x * (3 - 2 * x);

  const SCENES = {
    drone: {
      svg: `<rect width="400" height="180" fill="var(--bg)"/><g data-p="hills" fill="var(--line)"><ellipse cx="90" cy="170" rx="150" ry="42"/><ellipse cx="390" cy="172" rx="170" ry="54"/><ellipse cx="700" cy="170" rx="170" ry="40"/></g>
<g data-p="tree"><rect x="-6" y="118" width="12" height="42" fill="#6b4a2f"/><path d="M-32 128 q-8-24 12-32 q0-26 20-26 q20 0 20 26 q20 8 12 32 z" fill="light-dark(#2f7d4f,#58ad7a)"/></g><rect y="160" width="400" height="20" fill="var(--ink)" opacity=".85"/>
<g data-p="drone"><path d="M-34 -9 H34 M0 -9 V-2" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/><path d="M-17 -4 h34 l-5 13 q-1 3-5 3 h-14 q-4 0-5-3z" fill="var(--ink)"/><g fill="var(--mute)"><ellipse data-p="r1" cx="-34" cy="-14" rx="17" ry="2.5"/><ellipse data-p="r2" cx="34" cy="-14" rx="17" ry="2.5"/></g><circle cx="9" cy="4" r="4.5" fill="var(--hot)"/></g>
<g data-p="bang" stroke="var(--hot)" stroke-width="5" stroke-linecap="round"><path d="M-26 -22 l-12 -12 M0 -30 v-16 M26 -22 l12 -12"/></g>`,
      draw(p, t, v) {
        const hit = 7.9, crashed = v === 0 && t > hit, world = crashed ? hit : t, fall = ease(part(t, hit, hit + 1.6));
        p.tree.setAttribute('transform', `translate(${110 + (9 - world) * 40} 0)`);
        p.hills.setAttribute('transform', `translate(${-world * 9} 0)`);
        const up = v === 1 ? ease(part(t, 2, 5)) * 62 - ease(part(t, 11.5, 14.5)) * 40 : 0;
        p.drone.setAttribute('transform', crashed ? `translate(${110 - fall * 24} ${104 + fall * 43}) rotate(${-fall * 155})` : `translate(110 ${104 - up + Math.sin(t * 2.4) * 2}) rotate(${v === 1 && t > 2 && t < 5 ? -8 : 3})`);
        const spin = crashed && fall === 1 ? 17 : 3 + 14 * Math.abs(Math.sin(t * 19));
        p.r1.setAttribute('rx', spin); p.r2.setAttribute('rx', spin);
        p.bang.setAttribute('transform', 'translate(128 100)');
        p.bang.style.opacity = crashed ? 1 - part(t, hit + 1, hit + 3) : 0;
      },
    },
    watch: {
      svg: `<rect width="400" height="180" fill="var(--bg)"/><path d="M62 0 h76 l8 34 h-92z M54 146 h92 l-8 34 h-76z" fill="var(--mute)"/><rect x="30" y="22" width="140" height="136" rx="30" fill="var(--ink)"/><rect x="170" y="74" width="7" height="26" rx="3" fill="var(--ink)"/><rect x="40" y="32" width="120" height="116" rx="22" fill="#06222e"/>
<g data-p="heart"><path d="M0 9 C-16 -3 -9 -13 0 -5 C9 -13 16 -3 0 9z" fill="#ff2e7e"/></g><text data-p="bpm" x="82" y="63" style="fill:#fff">72</text><g data-p="note" fill="#bfe3ee"><circle cx="136" cy="62" r="5"/><path d="M140 62 V42 l9 4" stroke="#bfe3ee" stroke-width="2.5" fill="none"/></g>
<rect x="50" y="78" width="100" height="58" rx="10" fill="#0f4256"/><path d="M50 122 Q80 80 104 108 T150 92" stroke="#7fb6c8" stroke-width="5" fill="none"/><g data-p="pin"><path d="M0 0 C-14 -16 -8 -26 0 -26 C8 -26 14 -16 0 0z" data-p="pinfill"/><circle cy="-17" r="3.6" fill="#06222e"/></g>
<g><text x="206" y="52" data-p="big" style="font-size:20px"></text><text class="l" x="206" y="78" data-p="sub"></text><rect x="206" y="102" width="160" height="10" fill="var(--line)"/><rect data-p="fill" x="206" y="102" height="10" fill="var(--block)"/><path data-p="due" d="M339.3 92 V122" stroke="var(--hot)" stroke-width="2.5" stroke-dasharray="5 3"/><text class="l" x="339" y="140" text-anchor="middle">due at 20</text></g>`,
      draw(p, t, v, plan, tasks) {
        const now = plan.slots.find(s => s.start <= t && t < s.end), runs = n => now && tasks[now.task].name === n;
        const done = plan.finish(tasks.findIndex(k => k.name === 'gps'), 1), found = t >= done, late = !found && t > 20;
        p.heart.setAttribute('transform', `translate(66 58) scale(${runs('heart') ? 1.4 : 1})`);
        p.note.style.opacity = v === 0 ? 0 : runs('music') ? 1 : .3;
        p.pin.setAttribute('transform', `translate(104 ${found ? 108 : 104 + Math.sin(t * 3) * 3})`);
        p.pin.style.opacity = found ? 1 : .55;
        p.pinfill.setAttribute('fill', late || (found && done > 20) ? '#ff2e7e' : found ? '#fff' : '#7fb6c8');
        p.big.textContent = found ? 'Position found' : late ? 'Position is late' : 'Finding position…';
        p.big.style.fill = late || (found && done > 20) ? 'var(--hot-text)' : 'var(--ink)';
        p.sub.textContent = found ? `at ${done}` : runs('gps') ? 'GPS is working' : 'GPS is waiting';
        const x = Math.min(t, done) / 24 * 160;
        p.fill.setAttribute('width', x);
        p.fill.setAttribute('fill', x > 133.4 ? 'var(--hot)' : 'var(--block)');
      },
    },
    chip: {
      svg: `<rect width="400" height="180" fill="var(--bg)"/><path d="M160 70 H222 V44 H262 M160 104 H262" stroke="var(--line)" stroke-width="6" fill="none"/><path data-p="w0" d="M160 70 H222 V44 H262" stroke="var(--hot)" stroke-width="6" fill="none"/><path data-p="w1" d="M160 104 H262" stroke="var(--hot)" stroke-width="6" fill="none"/>
<g stroke="var(--mute)" stroke-width="5">${[56, 78, 100, 122].map(y => `<path d="M34 ${y} H50 M150 ${y} H166"/>`).join('')}</g><rect x="48" y="40" width="104" height="98" rx="8" fill="var(--ink)"/><circle cx="62" cy="54" r="4" fill="var(--bg)"/><text x="100" y="86" text-anchor="middle" data-p="speed" style="fill:var(--bg)"></text><text class="l" x="100" y="108" text-anchor="middle" data-p="busy" style="fill:var(--bg)"></text>
<path d="M262 44 q14-16 28 0 q-14 16-28 0z" fill="var(--ink)"/><circle data-p="eye" cx="276" cy="44" r="5" fill="var(--bg)"/><text class="l" x="298" y="49">sensor</text>
<g data-p="gear"><g data-p="teeth">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect x="-7" y="-46" width="14" height="16" rx="2" transform="rotate(${a})"/>`).join('')}<circle r="35"/></g><circle r="12" fill="var(--bg)"/><circle cx="22" r="4" fill="var(--bg)"/></g><text class="l" x="306" y="172" text-anchor="middle" data-p="gl"></text>`,
      draw(p, t, v, plan, tasks) {
        const now = plan.slots.find(s => s.start <= t && t < s.end);
        const late = plan.late[0], jam = late && t > late.deadline && t < late.finish;
        const angle = !late || t <= late.deadline ? t : t < late.finish ? late.deadline + Math.sin(t * 40) * .03 : t - 1;
        p.speed.textContent = v === 0 ? 'Fast chip' : 'Half speed';
        p.busy.textContent = `${Math.round(plan.use)}% busy`;
        p.w0.style.opacity = now && now.task === 0 ? 1 : 0; p.w1.style.opacity = now && now.task === 1 ? 1 : 0;
        p.eye.setAttribute('fill', now && now.task === 0 ? 'var(--hot)' : 'var(--bg)');
        p.gear.setAttribute('transform', `translate(306 112) rotate(${angle * 38}) scale(.93)`);
        p.teeth.setAttribute('fill', jam ? 'var(--hot)' : 'var(--ink)');
        p.gl.textContent = jam ? 'motor stuck' : 'motor'; p.gl.style.fill = jam ? 'var(--hot-text)' : '';
      },
    },
    homework: {
      svg: `<rect width="400" height="180" fill="var(--bg)"/><g transform="rotate(-1.2 200 90)"><rect x="24" y="10" width="352" height="160" fill="light-dark(#fff,#123f51)"/><g stroke="var(--line)" stroke-width="1.5"><path d="M24 56 H376 M24 92 H376 M24 128 H376"/><path d="M66 10 V170" stroke="var(--hot)" opacity=".6"/></g>
<g class="m"><text class="m" x="44" y="51">a</text><text class="m" x="44" y="87">b</text><text class="m" x="44" y="123">c</text></g>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<text class="l" x="${78 + n * 32}" y="150" text-anchor="middle" style="font-size:13px">${n}</text>`).join('')}
<g fill="none" stroke="var(--ink)" stroke-width="9" stroke-linecap="round" stroke-dasharray="100" ><path data-p="s0" pathLength="100" d="M83 46 q22-3 46 1 t40-1"/><path data-p="s1" pathLength="100" d="M179 82 q10-2 22 0"/><path data-p="s2" pathLength="100" d="M339 118 q10 2 22 0"/></g>
<g fill="none" stroke="var(--hot)" stroke-width="3.5"><ellipse data-p="c1" cx="190" cy="82" rx="25" ry="15"/><path data-p="ar" d="M162 82 H142 m7 -7 l-8 7 l8 7"/><rect data-p="c0" x="110" y="69" width="32" height="26" rx="3" stroke-dasharray="6 4"/></g><path data-p="ok" d="M343 96 l7 8 l15 -18" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/>
<g data-p="pencil"><path d="M0 0 l5 -13 l9 6z" fill="#e8c9a0"/><path d="M5 -13 l27 -40 l9 6 l-27 40z" fill="#e2a400"/><path d="M32 -53 l5 -7 l9 6 l-5 7z" fill="#ff8fb6"/><path d="M0 0 l2 -5 l3 2z" fill="#222"/></g></g>`,
      draw(p, t, v) {
        const at = v === 1 ? 9 : t, strokes = [[0, 3, 83, 169, 46], [3, 4, 179, 201, 82], [8, 9, 339, 361, 118]];
        strokes.forEach(([a, b], i) => { const x = part(at, a, b); p['s' + i].setAttribute('stroke-dashoffset', 100 - x * 100); p['s' + i].style.opacity = x ? 1 : 0; });
        const i = strokes.findIndex(s => at < s[1]), s = strokes[i] || strokes[2], before = strokes[i - 1];
        let x = s[2] + (s[3] - s[2]) * part(at, s[0], s[1]), y = s[4];
        if (before && at < s[0]) { const k = ease(part(at, before[1], s[0])); x = before[3] + (s[2] - before[3]) * k; y = before[4] + (s[4] - before[4]) * k - Math.sin(k * 3.14) * 14; }
        p.pencil.setAttribute('transform', `translate(${x} ${y})`);
        p.pencil.style.opacity = v === 1 ? 0 : 1;
        p.c1.style.opacity = p.ar.style.opacity = p.c0.style.opacity = v === 1 && t >= 1 ? 1 : 0;
        p.ok.style.opacity = v === 1 && t >= 8.6 ? 1 : 0;
      },
    },
  };

  // [tab, program, method, code to show, what is said and from when. "!" marks bad news]
  const CASES = [
    { title: 'Give the right task the top priority', scene: 'drone', to: 16, file: 'drone.slang',
      text: 'A drone sends video, reads sensors and steers. If video has the highest priority, steering is due at 5 and finishes at 14. Swap the two priorities and everything fits, on the same processor.',
      films: [
        ['Video first', 'videoFirst', 'priority', 'task video    { priority = <mark>3</mark>; … }\ntask steering { priority = <mark>1</mark>; … }', [[0, 'Video has the top priority, so it runs first.'], [5, '!Steering was due now. It is still waiting.'], [7.9, '!Nobody steered, and the tree is here.'], [12, '!Steering finally runs. SchedLang shows this before you fly.']]],
        ['Steering first', 'steeringFirst', 'priority', 'task video    { priority = <mark>1</mark>; … }\ntask steering { priority = <mark>3</mark>; … }', [[0, 'Steering now has the top priority, so it runs first.'], [2, 'Steering is done at 2, and the drone climbs.'], [4, 'Video uses the time that is left.'], [9.5, 'Over the tree. Every deadline is met.']]]] },
    { title: 'Find out if one more feature fits', scene: 'watch', to: 24, file: 'watch.slang',
      text: 'A watch is 90% busy and always on time. Music would need another 30%. That is more than the processor has, so something will be late whatever the method. You know it before writing any of the music code.',
      films: [
        ['Today', 'watchToday', 'deadline', 'task heart { … }\ntask screen { … }\ntask gps { … }', [[0, 'The heart sensor and the screen are due sooner, so they go first.'], [6, 'GPS works in the time that is left.'], [18, 'Position found at 18, before it was due. The watch is 90% busy.']]],
        ['With music', 'watchMusic', 'deadline', 'task heart { … }\ntask screen { … }\ntask gps { … }\n<mark>task music { … }</mark>', [[0, 'Music joins. The tasks now need 120% of the processor.'], [9, 'GPS gets one unit, then it has to wait again.'], [20, '!GPS was due now, and it is not finished.'], [24, '!Found at 24, which is 4 too late. Leave music out, or make it lighter.']]]] },
    { title: 'See if a cheaper chip is enough', scene: 'chip', to: 16, file: 'chip.slang',
      text: 'On a chip with half the speed, every duration doubles. These two tasks go from 49% to 97% busy. With highest priority first, the cheaper chip is late. With earliest deadline first, it is enough.',
      films: [
        ['Fast chip', 'fastChip', 'priority', 'task sensor { duration = <mark>1</mark>; … }\ntask motor  { duration = <mark>2</mark>; … }', [[0, 'The fast chip has a lot of free time. Is it more than you need?'], [8, 'Every deadline is met, and half of the time nobody runs.']]],
        ['Half speed, by priority', 'slowChip', 'priority', 'task sensor { duration = <mark>2</mark>; … }\ntask motor  { duration = <mark>4</mark>; … }', [[0, 'Half the speed, so both durations double.'], [5, 'The sensor is back. It has priority, so it interrupts the motor.'], [7, '!The motor was due now, and its work is not finished.'], [8, 'The motor carries on, but it was late once.']]],
        ['Half speed, by deadline', 'slowChip', 'deadline', 'task sensor { duration = 2; … }\ntask motor  { duration = 4; … }', [[0, 'The same chip and the same tasks, with the other method.'], [5, 'The sensor is back, but the motor is due sooner. It carries on.'], [6, 'The motor is done at 6, in time.'], [12, 'Every deadline is met. The cheaper chip is enough.']]]] },
    { title: 'Check a scheduling exercise', scene: 'homework', to: 9, file: 'gap.slang',
      text: 'Operating systems courses ask you to draw these timelines by hand. Write the tasks down, compare your drawing, and see exactly where it went wrong.',
      films: [
        ['Drawn by hand', 'gap', 'priority', 'task a { priority = 1; … }\ntask b { priority = 2; start = 1; … }\ntask c { priority = 1; start = 8; … }', [[0, 'First a runs for 3.'], [3, 'Then b runs for 1.'], [4, 'Nobody is waiting until 8.'], [8, 'Then c. The drawing is finished. Is it right?']], true],
        ['Checked by SchedLang', 'gap', 'priority', 'task a { priority = <mark>1</mark>; … }\ntask b { priority = <mark>2</mark>; start = <mark>1</mark>; … }\ntask c { priority = 1; start = 8; … }', [[0, 'SchedLang works out the same tasks.'], [1, '!b is ready at 1 and more important, so it should run here, not at 3.'], [2, 'Then a carries on and finishes at 4.'], [8.6, 'c was right. One mistake found.']]]] },
  ];

  $('cases').innerHTML = CASES.map((c, i) => `<div class="case"><div><h3>${c.title}</h3><p>${c.text}</p><button data-case="${i}">Open ${c.file} in the terminal</button></div>
<figure class="film" id="film${i}"><div class="bar tabs">${c.films.map(f => `<button aria-pressed="false">${f[0]}</button>`).join('')}</div><pre></pre><svg viewBox="0 0 400 180" role="img" aria-label="${c.title}">${SCENES[c.scene].svg}</svg><div class="time"></div><p class="say" aria-live="off"></p><div class="bar"><button class="go">Play</button></div></figure></div>`).join('');

  CASES.forEach((c, i) => {
    const box = $('film' + i), scene = SCENES[c.scene], tabs = [...box.querySelectorAll('.tabs button')], go = box.querySelector('.go'), say = box.querySelector('.say');
    const p = {};
    for (const e of box.querySelectorAll('[data-p]')) p[e.dataset.p] = e;
    // Keep the height the same in every version, so that the page does not jump
    box.querySelector('pre').style.minHeight = Math.max(...c.films.map(f => f[3].split('\n').length)) * 1.8 + 'em';
    box.querySelector('.time').style.minHeight = Math.max(...c.films.map(f => read(OUTPUT[f[1]]).tasks.length)) * 38 + 20 + 'px';
    let v = 0, t = 0, last = 0, playing = false, started = false, wait = 0, tour = true, tasks, plan, blocks;
    const open = n => {
      v = n; t = 0; wait = 0;
      const answer = read(OUTPUT[c.films[v][1]]);
      tasks = answer.tasks; plan = answer.plans[c.films[v][2]];
      tabs.forEach((b, k) => b.setAttribute('aria-pressed', k === v));
      box.querySelector('pre').innerHTML = c.films[v][3];
      box.querySelector('.time').innerHTML = gantt(tasks, c.films[v][5] ? [] : plan.slots, c.to, { now: 0 });
      blocks = [...box.querySelectorAll('.track i')].map(e => [e, parseFloat(e.style.left), parseFloat(e.style.width)]);
    };
    const draw = () => {
      const x = Math.min(t, c.to) / c.to * 100;
      for (const [e, left, width] of blocks) e.style.clipPath = `inset(0 ${100 - Math.min(1, Math.max(0, (x - left) / width)) * 100}% 0 0)`;
      box.querySelector('.clock').style.left = x + '%';
      scene.draw(p, t, v, plan, tasks);
      const line = c.films[v][4].filter(s => s[0] <= t + .001).pop()[1], bad = line[0] === '!';
      if (say.textContent !== line.slice(+bad)) { say.textContent = line.slice(+bad); say.classList.toggle('hot', bad); }
    };
    // The first time, the versions play one after the other. Once someone picks one, it stays on that one
    const isLast = () => !tour || v === c.films.length - 1;
    const label = () => go.textContent = playing ? 'Pause' : isLast() && t >= c.to ? 'Play again' : 'Play';
    const frame = time => {
      if (!playing) return;
      const dt = Math.min(.05, Math.max(0, time - last) / 1000); last = time; // the first frame can carry an earlier time
      if (t < c.to) t = Math.min(c.to, t + dt * c.to / 8);
      else if (isLast()) { playing = false; label(); }
      else if ((wait += dt) > 2.2) open(v + 1);
      draw();
      requestAnimationFrame(frame);
    };
    const play = () => { started = true; if (playing) return; playing = true; last = performance.now(); label(); requestAnimationFrame(frame); };
    const pause = () => { playing = false; label(); };
    tabs.forEach((b, k) => b.onclick = () => { tour = false; open(k); if (still) { t = c.to; started = true; draw(); label(); } else { draw(); play(); } });
    go.onclick = () => { if (playing) return pause(); if (t >= c.to) { tour = false; open(v); } play(); };
    open(0);
    if (still) t = c.to;
    draw(); label();
    const seen = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !started && !still) play();
      else if (!e.isIntersecting && playing) { pause(); started = false; }
    }, { threshold: .5 });
    seen.observe(box);
  });

  $('cases').addEventListener('click', e => {
    const c = CASES[e.target.dataset.case];
    if (!c) return;
    $('example').value = c.file;
    $('example').dispatchEvent(new Event('change'));
    location.hash = 'try';
  });
}

// ---- The menu on phones
{
  const button = $('menu'), links = $('links');
  const open = yes => { links.classList.toggle('open', yes); button.setAttribute('aria-expanded', yes); };
  button.onclick = () => open(button.getAttribute('aria-expanded') !== 'true');
  // Any tap outside closes it, and so does choosing a link
  document.addEventListener('click', e => { if (!button.contains(e.target) && (!links.contains(e.target) || e.target.closest('a'))) open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && links.classList.contains('open')) { open(false); button.focus(); } });
}

// ---- Five pages in one file. The part of the address after # says which one is open
{
  const pages = [...document.querySelectorAll('main')];
  const show = () => {
    const target = document.getElementById(location.hash.slice(1)) || $('top');
    const page = target.closest('main') || pages[0];
    for (const p of pages) p.hidden = p !== page;
    document.title = page.dataset.title;
    for (const a of document.querySelectorAll('#links a[href^="#"]')) a.toggleAttribute('aria-current', page.contains($(a.hash.slice(1))) && (a.hash === '#install') === (target.id === 'install'));
    // The start of a page goes to the very top, and a part of the docs to that part
    if (target === page.querySelector('header, section')) scrollTo({ top: 0, behavior: 'instant' });
    else target.scrollIntoView({ behavior: 'instant' });
  };
  addEventListener('hashchange', show);
  // A second click on the same link does not change the address
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a && a.hash === location.hash) show(); });
  show();
}

for (const b of document.querySelectorAll('[data-copy]')) b.onclick = async () => {
  const note = b.parentElement.querySelector('[role=status]');
  try { await navigator.clipboard.writeText($(b.dataset.copy).textContent); note.textContent = 'Copied'; }
  catch { note.textContent = 'Could not copy. Select the text instead.'; }
};
}
