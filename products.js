// SUMBER KEBENARAN HARGA & FILE PRODUK.
// Harga di medicore-ops.html hanya untuk tampilan — yang benar-benar ditagih ke
// pembeli adalah harga di file ini. Pastikan keduanya selalu disinkronkan manual
// setiap kali Anda mengubah harga produk.
//
// fileKey = nama file di folder backend/files/ yang akan dikirim ke pembeli.
// Ganti file placeholder di files/ dengan file produk asli (xlsx/docx/pdf/zip),
// lalu sesuaikan ekstensi fileKey di bawah ini agar cocok.

module.exports = [
  { id: 'prod-1',  name: 'Hospital Asset Management System',        price: 349000, fileKey: 'prod-1.txt' },
  { id: 'prod-2',  name: 'Medical Equipment Inventory Tracker',     price: 185000, fileKey: 'prod-2.txt' },
  { id: 'prod-3',  name: 'Calibration Monitoring Dashboard',        price: 229000, fileKey: 'prod-3.txt' },
  { id: 'prod-4',  name: 'Preventive Maintenance Planner',          price: 220000, fileKey: 'prod-4.txt' },
  { id: 'prod-5',  name: 'Hospital Accreditation Toolkit',          price: 379000, fileKey: 'prod-5.txt' },
  { id: 'prod-6',  name: 'Internal Audit Checklist',                price: 149000, fileKey: 'prod-6.txt' },
  { id: 'prod-7',  name: 'Healthcare Risk Register',                price: 199000, fileKey: 'prod-7.txt' },
  { id: 'prod-8',  name: 'Disaster Preparedness Toolkit',           price: 249000, fileKey: 'prod-8.txt' },
  { id: 'prod-9',  name: 'Clinic Management Spreadsheet',           price: 215000, fileKey: 'prod-9.txt' },
  { id: 'prod-10', name: 'Healthcare Financial Dashboard',          price: 289000, fileKey: 'prod-10.txt' },
  { id: 'prod-11', name: 'Nursing Documentation Pack',              price: 195000, fileKey: 'prod-11.txt' },
  { id: 'prod-12', name: 'Perioperative Observation Template',      price: 179000, fileKey: 'prod-12.txt' },
  { id: 'prod-13', name: 'Staff Scheduling Dashboard',              price: 189000, fileKey: 'prod-13.txt' },
  { id: 'prod-14', name: 'Medical Stock Inventory',                 price: 209000, fileKey: 'prod-14.txt' },
  { id: 'prod-15', name: 'Incident Reporting System',               price: 195000, fileKey: 'prod-15.txt' },
  { id: 'prod-16', name: 'Healthcare Quality Indicator Dashboard',  price: 259000, fileKey: 'prod-16.txt' },
  { id: 'prod-17', name: 'Google Sheets Automation Toolkit',        price: 219000, fileKey: 'prod-17.txt' },
  { id: 'prod-18', name: 'Hospital Operational Reporting Pack',     price: 235000, fileKey: 'prod-18.txt' }
];
