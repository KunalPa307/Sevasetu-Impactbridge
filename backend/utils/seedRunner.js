const { seedIfEmpty } = require('./seed');

const result = seedIfEmpty();
console.log(result.message);
