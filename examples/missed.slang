# Both tasks repeat. Together they need 97% of the processor.
# Highest priority first misses a deadline. Earliest deadline first meets them all.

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
