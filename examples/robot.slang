# A small robot. The camera starts a little later than the rest.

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
