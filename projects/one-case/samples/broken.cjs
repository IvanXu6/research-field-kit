'use strict';
// A realistic regression. Formatting as a number silently discards leading zeroes.
module.exports=input=>String(Number(input.split('-').at(-1)));
