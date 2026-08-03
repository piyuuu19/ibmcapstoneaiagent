/**
 * Coffee Shop Dataset Generator
 * Generates 10,000 realistic Indonesian coffee shop transactions
 */

const fs = require('fs');

// ─── Reference Data ────────────────────────────────────────────────────────────
const branches = ['Sudirman', 'Kemang', 'Senopati', 'BSD City', 'Kelapa Gading', 'Pondok Indah', 'Menteng', 'Gading Serpong'];
const cities   = { Sudirman:'Jakarta', Kemang:'Jakarta', Senopati:'Jakarta', Menteng:'Jakarta', 'BSD City':'Tangerang', 'Gading Serpong':'Tangerang', 'Kelapa Gading':'Jakarta', 'Pondok Indah':'Jakarta' };

const products = {
  Coffee: [
    { name:'Espresso',      price:28000 },
    { name:'Americano',     price:32000 },
    { name:'Latte',         price:38000 },
    { name:'Cappuccino',    price:36000 },
    { name:'Caramel Latte', price:42000 },
    { name:'Mocha',         price:40000 },
    { name:'Matcha Latte',  price:40000 },
    { name:'Flat White',    price:38000 },
  ],
  'Non-Coffee': [
    { name:'Chocolate',     price:35000 },
    { name:'Tea',           price:22000 },
    { name:'Fruit Juice',   price:30000 },
    { name:'Milk Shake',    price:38000 },
  ],
  Food: [
    { name:'Croissant',     price:28000 },
    { name:'Muffin',        price:22000 },
    { name:'Brownies',      price:25000 },
    { name:'Cheesecake',    price:35000 },
    { name:'Donut',         price:18000 },
    { name:'French Fries',  price:28000 },
    { name:'Garlic Bread',  price:22000 },
  ],
};

const paymentMethods    = ['QRIS','E-Wallet','Cash','Credit Card','Debit Card'];
const salesChannels     = ['In-Store','Online','Delivery','Drive-Thru'];
const orderTypes        = ['Dine-In','Take Away','Delivery'];
const customerTypes     = ['Student','Office Worker','Freelancer','Tourist','Homemaker'];
const membershipStatus  = ['Member','Non-Member'];
const visitFrequencies  = ['Daily','Weekly','Bi-Weekly','Monthly','Occasional'];
const customerSegments  = ['High Value','Regular','Price Sensitive','New Customer','Loyal Customer'];
const genders           = ['Male','Female'];

// ─── Helpers ──────────────────────────────────────────────────────────────────
const rand        = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const randFloat   = (min, max, d=2) => parseFloat((Math.random() * (max - min) + min).toFixed(d));
const pick        = (arr) => arr[rand(0, arr.length - 1)];
const weightedPick = (arr, weights) => {
  const total = weights.reduce((a,b) => a+b, 0);
  let r = Math.random() * total, cum = 0;
  for (let i = 0; i < arr.length; i++) { cum += weights[i]; if (r < cum) return arr[i]; }
  return arr[arr.length - 1];
};

function randomDate(start, end) {
  return new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
}

function formatDate(d) {
  return d.toISOString().split('T')[0];
}

function generateTime(hour) {
  const m = rand(0, 59).toString().padStart(2,'0');
  const s = rand(0, 59).toString().padStart(2,'0');
  return `${hour.toString().padStart(2,'0')}:${m}:${s}`;
}

// Peak hours: 08-10, 17-20; off-peak: rest
function pickHour() {
  const r = Math.random();
  if (r < 0.30) return rand(8, 10);   // morning peak
  if (r < 0.60) return rand(17, 20);  // evening peak
  if (r < 0.80) return rand(11, 16);  // midday
  return rand(6, 22);                  // other
}

function getWeekday(date) {
  return date.getDay(); // 0=Sun, 6=Sat
}

// ─── Main Generator ───────────────────────────────────────────────────────────
const records = [];
const startDate = new Date('2024-01-01');
const endDate   = new Date('2024-12-31');

let txCounter = 1;
const customerPool = Array.from({length:2000}, (_,i) => `CUST${String(i+1).padStart(5,'0')}`);

for (let i = 0; i < 10000; i++) {
  const txDate   = randomDate(startDate, endDate);
  const weekday  = getWeekday(txDate);
  const isWeekend = weekday === 0 || weekday === 6;
  const hour     = pickHour();
  const txTime   = generateTime(hour);
  const branch   = pick(branches);
  const city     = cities[branch];

  // Customer type with weekday/weekend behavior
  let customerType;
  if (!isWeekend && hour >= 8 && hour <= 17) {
    customerType = weightedPick(customerTypes, [15, 45, 20, 10, 10]);
  } else if (hour >= 12 && hour <= 18) {
    customerType = weightedPick(customerTypes, [40, 20, 20, 10, 10]);
  } else {
    customerType = pick(customerTypes);
  }

  // Membership: ~40% members
  const membership = weightedPick(membershipStatus, [40, 60]);

  // Customer segment drives discount and spending
  const segmentWeights = membership === 'Member'
    ? [20, 30, 10, 15, 25]   // members skew high-value / loyal
    : [10, 35, 25, 25,  5];
  const segment = weightedPick(customerSegments, segmentWeights);

  // Product category: coffee ~60%, non-coffee ~15%, food ~25%
  const categoryWeights = isWeekend ? [55, 17, 28] : [62, 14, 24];
  const category = weightedPick(['Coffee','Non-Coffee','Food'], categoryWeights);
  const productList = products[category];
  const product = pick(productList);

  // Quantity
  let qty;
  if (segment === 'High Value') qty = weightedPick([1,2,3,4,5],[10,30,30,20,10]);
  else qty = weightedPick([1,2,3],[50,35,15]);

  // Discount based on segment
  let discount;
  if (segment === 'Price Sensitive') discount = randFloat(10, 25);
  else if (segment === 'High Value')  discount = randFloat(0, 5);
  else if (membership === 'Member')   discount = randFloat(5, 15);
  else discount = randFloat(0, 10);

  const unitPrice   = product.price;
  const grossAmount = unitPrice * qty;
  const discAmt     = parseFloat((grossAmount * discount / 100).toFixed(0));
  const salesAmount = grossAmount - discAmt;

  // Loyalty points only for members
  const loyaltyPoints = membership === 'Member' ? Math.floor(salesAmount / 1000) : 0;

  // Payment: QRIS & E-Wallet most common
  const payment = weightedPick(paymentMethods, [35, 30, 15, 12, 8]);

  // Sales channel: delivery higher on weekends
  let channel;
  if (isWeekend) {
    channel = weightedPick(salesChannels, [35, 15, 35, 15]);
  } else {
    channel = weightedPick(salesChannels, [55, 15, 18, 12]);
  }

  // Order type correlates with channel
  let orderType;
  if (channel === 'Delivery')   orderType = 'Delivery';
  else if (channel === 'Drive-Thru') orderType = 'Take Away';
  else orderType = weightedPick(['Dine-In','Take Away'], [65, 35]);

  // Visit frequency
  let visitFreq;
  if (segment === 'Loyal Customer' || membership === 'Member') {
    visitFreq = weightedPick(visitFrequencies, [20, 40, 20, 15, 5]);
  } else if (segment === 'New Customer') {
    visitFreq = weightedPick(visitFrequencies, [5, 10, 15, 25, 45]);
  } else {
    visitFreq = weightedPick(visitFrequencies, [10, 25, 25, 25, 15]);
  }

  // Age based on customer type
  let age;
  if (customerType === 'Student')       age = rand(17, 25);
  else if (customerType === 'Office Worker') age = rand(24, 45);
  else if (customerType === 'Freelancer')    age = rand(22, 40);
  else if (customerType === 'Tourist')       age = rand(20, 55);
  else age = rand(25, 55);

  const customerId = pick(customerPool);
  const gender = pick(genders);
  const txId = `TXN${String(txCounter++).padStart(6,'0')}`;

  records.push({
    Transaction_ID:    txId,
    Transaction_Date:  formatDate(txDate),
    Transaction_Time:  txTime,
    Branch:            branch,
    City:              city,
    Customer_ID:       customerId,
    Customer_Age:      age,
    Gender:            gender,
    Customer_Type:     customerType,
    Membership_Status: membership,
    Product_Category:  category,
    Product_Name:      product.name,
    Quantity:          qty,
    Unit_Price:        unitPrice,
    Discount:          parseFloat(discount.toFixed(2)),
    Sales_Amount:      salesAmount,
    Payment_Method:    payment,
    Sales_Channel:     channel,
    Order_Type:        orderType,
    Loyalty_Points:    loyaltyPoints,
    Visit_Frequency:   visitFreq,
    Customer_Segment:  segment,
  });
}

// Sort by date
records.sort((a, b) => new Date(a.Transaction_Date) - new Date(b.Transaction_Date));

fs.writeFileSync('coffee_shop_dataset.json', JSON.stringify(records, null, 2));
console.log(`Generated ${records.length} records → coffee_shop_dataset.json`);
