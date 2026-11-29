// The makes are used as badges on stylized game vehicles. Dimensions and tuning are in-game.
export const carModels=[
  {id:'porsche',make:'Porsche',name:'Porsche Sport GT',layout:'porsche',
    w:2.03,l:4.43,h:1.23,radius:0.34,mass:1450,top:52,accel:16.2,steering:1.78,
    body:'#db695b',glass:'#2a4a57',roof:0.49,cabinCenter:0.045,roofCenter:0.012,roofStretch:0.57,belt:0.545},
  {id:'toyota-sedan',make:'Toyota',name:'Toyota Sedan',layout:'sedan',
    w:1.98,l:4.65,h:1.51,radius:0.345,mass:1610,top:38,accel:11.8,steering:1.41,
    body:'#649bc1',glass:'#2a5060',roof:0.56},
  {id:'ford-suv',make:'Ford',name:'Ford SUV',layout:'suv',
    w:2.18,l:4.92,h:1.94,radius:0.43,mass:2150,top:31,accel:9.1,steering:1.23,
    body:'#caa351',glass:'#2a4e55',roof:0.69,roofStretch:0.87},
  {id:'honda-hatch',make:'Honda',name:'Honda Hatchback',layout:'hatch',
    w:1.77,l:3.65,h:1.49,radius:0.33,mass:1100,top:34,accel:13.0,steering:1.88,
    body:'#7aa88e',glass:'#284958',roof:0.64,cabinCenter:0.08,roofCenter:0.10,roofStretch:0.82},
  {id:'toyota-taxi',make:'Toyota',name:'Toyota Taxi',layout:'sedan',
    w:1.99,l:4.59,h:1.57,radius:0.345,mass:1670,top:35,accel:10.5,steering:1.43,
    body:'#edb751',glass:'#35515a',roof:0.55,taxi:true},
  {id:'toyota-pickup',make:'Toyota',name:'Toyota Pickup',layout:'pickup',
    w:2.13,l:5.38,h:1.94,radius:0.40,mass:2070,top:34,accel:10.7,steering:1.29,
    body:'#e0d3ac',glass:'#2e525a',roof:0.40,cabinCenter:-0.08,roofCenter:-0.076,roofStretch:0.83},
  {id:'ford-pickup',make:'Ford',name:'Ford Pickup',layout:'pickup',
    w:2.22,l:5.55,h:2.06,radius:0.455,mass:2430,top:33,accel:9.8,steering:1.18,
    body:'#5e849d',glass:'#2a505b',roof:0.43,cabinCenter:-0.055,roofCenter:-0.05,roofStretch:0.88},
  {id:'ford-box',make:'Ford',name:'Ford Box Truck',layout:'box',
    w:2.57,l:7.68,h:3.52,cabHeight:2.49,radius:0.49,mass:6300,top:23,accel:5.8,steering:0.87,
    body:'#d4ddd2',glass:'#345760',roof:0.32,cabinCenter:-0.24,roofCenter:-0.23,roofStretch:0.88},
  {id:'ford-flatbed',make:'Ford',name:'Ford Flatbed Truck',layout:'flatbed',
    w:2.51,l:7.35,h:2.70,radius:0.49,mass:4780,top:25,accel:6.8,steering:0.94,
    body:'#bd884f',glass:'#365560',roof:0.32,cabinCenter:-0.24,roofCenter:-0.23,roofStretch:0.88},
  {id:'audi',make:'Audi',name:'Audi Sport Coupe',layout:'audi',
    w:2.02,l:4.48,h:1.29,radius:0.365,mass:1620,top:49,accel:15.2,steering:1.64,
    body:'#8199b4',glass:'#38525f',roof:0.46,cabinCenter:0.016,roofCenter:0.07,roofStretch:0.64,belt:0.55},
  {id:'bmw',make:'BMW',name:'BMW Sport Coupe',layout:'bmw',
    w:2.07,l:4.72,h:1.39,radius:0.365,mass:1730,top:48,accel:14.6,steering:1.56,
    body:'#5f7897',glass:'#315563',roof:0.49,cabinCenter:0.109,roofCenter:0.134,roofStretch:0.70,belt:0.55},
  {id:'honda-sedan',make:'Honda',name:'Honda Sedan',layout:'sedan',
    w:1.91,l:4.53,h:1.45,radius:0.34,mass:1430,top:37,accel:12.0,steering:1.53,
    body:'#b7898a',glass:'#2d5261',roof:0.57,roofCenter:0.07,roofStretch:0.73}
];

export const modelIndex=Object.fromEntries(carModels.map((model,i)=>[model.id,i]));

export const trafficModels=[
  'honda-sedan','toyota-sedan','ford-box','ford-suv','toyota-pickup',
  'ford-pickup','honda-hatch','ford-flatbed','toyota-taxi','toyota-sedan',
  'porsche','honda-sedan','ford-suv','audi','toyota-pickup','ford-pickup',
  'toyota-taxi','honda-hatch','bmw','toyota-sedan','ford-pickup',
  'ford-box','honda-sedan','toyota-taxi','honda-hatch','toyota-sedan'
];

const modelPaints={
  porsche:['Coral Red',['Glacier Silver','#b9c8cc'],['Midnight Blue','#32496a'],['Golden Yellow','#f1b957']],
  'toyota-sedan':['Harbor Blue',['Pearl White','#e1dfd3'],['Juniper Green','#5d8e7c'],['Graphite','#505964'],['Sandstone','#baa88e'],['Garnet','#9b4b5d'],['Slate Blue','#7887ae']],
  'ford-suv':['Ochre',['Pine Green','#55786b'],['Slate','#718290'],['Brick Red','#ad5d56']],
  'honda-hatch':['Sage Green',['Lilac','#9f94bc'],['Cloud White','#dadeda'],['Tangerine','#df985e'],['Lagoon Blue','#5b9fae']],
  'toyota-taxi':['Marigold',['Lemon Yellow','#ead071'],['Saffron','#e3a347'],['Pale Amber','#f0d28a']],
  'toyota-pickup':['Dune',['Forest Green','#597962'],['Garnet Red','#a45e59'],['Mist Blue','#7296a6']],
  'ford-pickup':['Steel Blue',['Graphite','#505d68'],['Burgundy','#825461'],['Arctic White','#dddeda'],['Copper','#ae7053']],
  'ford-box':['Cloud White',['Service Blue','#648eaa'],['Fleet Tan','#c3a681'],['Slate Green','#7b9690']],
  'ford-flatbed':['Copper',['Navy','#526485'],['Forest Green','#667c63'],['Service Red','#a9574f']],
  audi:['Glacier Blue',['Phantom Grey','#525866'],['Pearl White','#dfdfd6'],['Wine Red','#964d65']],
  bmw:['Atlantic Blue',['Alpine White','#e6e6df'],['Burgundy','#9a5368'],['Deep Green','#4c796d']],
  'honda-sedan':['Dusty Rose',['Pearl White','#deddd5'],['Ocean Blue','#597f9e'],['Charcoal','#565c63'],['Wine Red','#9e5969']]
};

export function modelPaint(model,index=0) {
  const [base,...options]=modelPaints[model.id];
  const palette=[[base,model.body],...options];
  const [name,hex]=palette[index%palette.length];
  return {name,hex};
}
