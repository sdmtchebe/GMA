export const shoreline = [
  [-143,-177],[-125,-170],[-110,-155],[-88,-151],[-63,-156],[-42,-172],
  [-19,-186],[4,-189],[23,-177],[42,-163],[66,-158],[87,-164],
  [110,-169],[134,-164],[153,-152],[174,-137],[180,-113],[170,-92],
  [153,-76],[148,-55],[152,-33],[168,-17],[187,-10],[202,6],
  [205,25],[193,39],[173,47],[158,60],[153,82],[156,105],
  [177,124],[181,143],[169,160],[146,166],[126,159],[106,148],
  [84,146],[61,151],[40,165],[18,183],[-7,190],[-33,184],
  [-57,171],[-79,159],[-100,156],[-124,160],[-146,163],[-167,152],
  [-178,135],[-179,111],[-168,93],[-151,79],[-145,59],[-147,36],
  [-160,20],[-181,15],[-197,2],[-202,-17],[-190,-36],[-168,-46],
  [-150,-65],[-147,-89],[-155,-110],[-170,-130],[-172,-151],[-159,-169]
];

export const coastalLayers = [
  { scale:1.06, height:-0.47, terrain:'#60aab0', map:'#27616b' },
  { scale:1.025, height:-0.42, terrain:'#91bdbc', map:'#46888a' },
  { scale:1.006, height:-0.37, terrain:'#b9b193', map:'#6a9995' },
  { scale:1, height:0, terrain:'#e1c397', map:'#a68f6e' },
  { scale:0.947, height:0.005, terrain:'#819d77', map:'#42685e' }
];

export const islandMapSize = 438;

export function onIsland(x,z,scale=1) {
  if(Math.abs(x)<139*scale&&Math.abs(z)<139*scale) return true;
  if(Math.abs(x)>206*scale||Math.abs(z)>191*scale) return false;
  x/=scale;
  z/=scale;
  let inside=false;
  for(let i=0,j=shoreline.length-1;i<shoreline.length;j=i++) {
    const [ax,az]=shoreline[i];
    const [bx,bz]=shoreline[j];
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax) inside=!inside;
  }
  return inside;
}
