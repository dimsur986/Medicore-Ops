// Mirror dari kupon di medicore-ops.html. Jaga agar selalu sinkron agar total
// yang muncul di popup Midtrans tidak berbeda dari yang dilihat pembeli di keranjang.
module.exports = [
  { code: 'HEALTHPRO15',  type: 'percent', value: 15,      minOrder: 0 },
  { code: 'RSUPGRADE100', type: 'fixed',   value: 100000,  minOrder: 400000 },
  { code: 'CLINIC20',     type: 'percent', value: 20,       minOrder: 500000 }
];
