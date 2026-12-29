'use strict';

// In-memory example. Replace review.example() with review.source(csv, {rate: 2048})
// to inspect synchronized 32-second measurements.
const review = require('..');
const result = review.scan(review.example());
console.log(JSON.stringify(result.summary, null, 2));
