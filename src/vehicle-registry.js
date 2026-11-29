import sprites from './sprites.js';

export const ownerFaces=Object.keys(sprites).filter(key=>key!=='mainfront');
export const trackingColor='#ffbd7c';
const firstNames=['Avery','Jordan','Morgan','Riley','Casey','Taylor','Sam','Alex','Parker'];
const lastNames=['Bennett','Chen','Navarro','Singh','Rivera','Lin','Brooks','Patel'];
const dateLabel=new Intl.DateTimeFormat('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
let nextSerial=0;

export const normalizePlate=value=>String(value??'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const dateAt=(year,month,day)=>new Date(Date.UTC(year,month,day));

export function createVehicleRecord(model,paint) {
  const serial=nextSerial++;
  const plate='HL-'+(2401+serial).toString().padStart(4,'0');
  const face=ownerFaces[serial%ownerFaces.length];
  const name=firstNames[serial%firstNames.length]+' '+lastNames[Math.floor(serial/firstNames.length)%lastNames.length];
  const year=2022+serial%4;
  const month=(serial*7+2)%12;
  const day=2+(serial*9)%25;
  const purchase=dateAt(year,month,day);
  return {
    plate,
    key:normalizePlate(plate),
    model:model.name,
    paint,
    topSpeed:Math.round(model.top*3.6),
    mass:model.mass,
    owner:{name,face,portrait:sprites[face].url},
    purchase:dateLabel.format(purchase),
    history:[
      {date:dateLabel.format(dateAt(year,month-5,day)),label:'First registration',detail:'Entered the Harborline vehicle register.'},
      {date:dateLabel.format(purchase),label:'Ownership transfer',detail:'Purchased by '+name+'.'},
      {date:dateLabel.format(dateAt(2026,(serial*3)%10,5+serial%19)),label:'Registry renewal',detail:'Registration and vehicle inspection completed.'}
    ]
  };
}

export function recordVehicleRepair(record) {
  const date=dateLabel.format(new Date());
  const last=record.history.at(-1);
  if(last?.date===date&&last.label==='Vehicle repaired') return;
  record.history.push({date,label:'Vehicle repaired',detail:'Damage cleared during the current city session.'});
}

export function lookupRegisteredCar(cars,value) {
  const key=normalizePlate(value);
  return cars.find(car=>car.registration.key===key)??null;
}
