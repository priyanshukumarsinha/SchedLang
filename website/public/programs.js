// The files that the terminal on the page starts with
const EXAMPLES = {
  'missed.slang': `# Both tasks repeat. Together they need 97% of the processor.

task sensor {
    priority = 2;
    duration = 2;
    deadline = 5;
    period = 5;
}

task motor {
    priority = 1;
    duration = 4;
    deadline = 7;
    period = 7;
}
`,
  'robot.slang': `# The camera starts a little later than the rest.

task motor {
    priority = 3;
    duration = 5;
    deadline = 20;
    period = 20;
}

task camera {
    priority = 2;
    duration = 10;
    deadline = 40;
    period = 40;
    start = 5;
}

task report {
    priority = 1;
    duration = 12;
    deadline = 80;
}
`,
  'gap.slang': `# b interrupts a. From 4 to 8 nobody is waiting.

task a { priority = 1; duration = 3; deadline = 10; }
task b { priority = 2; duration = 1; deadline = 4; start = 1; }
task c { priority = 1; duration = 1; deadline = 5; start = 8; }
`,
  'overload.slang': `# 125% of the processor. No method can save this.

task a { priority = 2; duration = 3; deadline = 4; period = 4; }
task b { priority = 1; duration = 3; deadline = 6; period = 6; }
`,
  'mistake.slang': `task motor {
    priority = 1
    deadline = 7;
}
`,
};

const one = (name, p) => `task ${name.padEnd(8)} { ${Object.entries(p).map(([k, v]) => `${k} = ${v};`).join(' ')} }\n`;
const drone = (video, steering) => '# A drone. All times are in milliseconds.\n\n' + one('video', { priority: video, duration: 8, deadline: 20, period: 20 }) + one('sensors', { priority: 2, duration: 2, deadline: 10, period: 10 }) + one('steering', { priority: steering, duration: 2, deadline: 5, period: 10 });
const watch = music => '# A smartwatch. All times are in milliseconds.\n\n' + one('heart', { priority: 4, duration: 1, deadline: 5, period: 5 }) + one('screen', { priority: 3, duration: 4, deadline: 10, period: 10 }) + one('gps', { priority: 1, duration: 6, deadline: 20, period: 20 }) + (music ? one('music', { priority: 2, duration: 3, deadline: 10, period: 10 }) : '');
const chip = slow => `# ${slow ? 'Half the speed, so every duration doubles.' : 'The fast chip.'}\n\n` + one('sensor', { priority: 2, duration: slow, deadline: 5, period: 5 }) + one('motor', { priority: 1, duration: slow * 2, deadline: 7, period: 7 });

// Every program that the page shows without asking the server
const PROGRAMS = {
  missed: EXAMPLES['missed.slang'], robot: EXAMPLES['robot.slang'], gap: EXAMPLES['gap.slang'],
  much: EXAMPLES['overload.slang'], mistake: EXAMPLES['mistake.slang'],
  videoFirst: drone(3, 1), steeringFirst: drone(1, 3), watchToday: watch(false), watchMusic: watch(true), fastChip: chip(1), slowChip: chip(2),
  pattern: 'task x { priority = 1; duration = 1; deadline = 2; period = 2; } task y { priority = 1; duration = 1; deadline = 3; period = 3; }',
};

// The use cases are files too
Object.assign(EXAMPLES, { 'drone.slang': PROGRAMS.videoFirst, 'watch.slang': PROGRAMS.watchMusic, 'chip.slang': PROGRAMS.slowChip });
