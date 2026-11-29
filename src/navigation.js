import {roads} from './world.js';

export const length = (x,z) => Math.hypot(x,z);
const distance = (a,b) => length(a.x-b.x,a.z-b.z);

function graph() {
  const nodes=[], edges=[];
  const ids=new Map();
  function node(x,z) {
    const key=x+','+z;
    if (!ids.has(key)) {
      ids.set(key,nodes.length);
      nodes.push({x,z,id:nodes.length,links:[]});
    }
    return nodes[ids.get(key)];
  }
  function link(a,b,crossing=null) {
    if(a.links.some(link=>link.to===b)) return;
    const cost=distance(a,b);
    a.links.push({to:b,cost,crossing});
    b.links.push({to:a,cost,crossing});
    edges.push({a,b,cost});
  }
  return {nodes,edges,node,link};
}

export const driving=graph();
export const walking=graph();
for(let ix=0;ix<5;ix++) for(let iz=0;iz<5;iz++) {
  const n=driving.node(roads[ix],roads[iz]);
  if(ix<4) driving.link(n,driving.node(roads[ix+1],roads[iz]));
  if(iz<4) driving.link(n,driving.node(roads[ix],roads[iz+1]));
}
for(let ix=0;ix<4;ix++) for(let iz=0;iz<4;iz++) {
  const a=walking.node(roads[ix]+10,roads[iz]+10);
  const b=walking.node(roads[ix+1]-10,roads[iz]+10);
  const c=walking.node(roads[ix+1]-10,roads[iz+1]-10);
  const d=walking.node(roads[ix]+10,roads[iz+1]-10);
  walking.link(a,b);
  walking.link(b,c);
  walking.link(c,d);
  walking.link(d,a);
  if(ix<3) {
    walking.link(b,walking.node(roads[ix+1]+10,b.z),[ix+1,iz,'x']);
    walking.link(c,walking.node(roads[ix+1]+10,c.z),[ix+1,iz+1,'x']);
  }
  if(iz<3) {
    walking.link(d,walking.node(d.x,roads[iz+1]+10),[ix,iz+1,'z']);
    walking.link(c,walking.node(c.x,roads[iz+1]+10),[ix+1,iz+1,'z']);
  }
}

function snap(point,network) {
  let closest;
  for(const edge of network.edges) {
    const {a,b,cost}=edge;
    const dx=b.x-a.x, dz=b.z-a.z;
    const u=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.z-a.z)*dz)/(cost*cost)));
    const projected={x:a.x+u*dx,z:a.z+u*dz};
    const offset=distance(point,projected);
    if(!closest||offset<closest.offset) closest={...projected,offset,edge,u};
  }
  return closest;
}

export function routeBetween(from,to,network) {
  const start=snap(from,network), end=snap(to,network);
  if(start.edge===end.edge) return [from,start,end];
  const nodes=network.nodes;
  const dist=new Float32Array(nodes.length).fill(Infinity);
  const previous=new Array(nodes.length);
  const seen=new Uint8Array(nodes.length);
  dist[start.edge.a.id]=start.u*start.edge.cost;
  dist[start.edge.b.id]=(1-start.u)*start.edge.cost;
  for(let step=0;step<nodes.length;step++){
    let n;
    for(const node of nodes) if(!seen[node.id]&&(!n||dist[node.id]<dist[n.id])) n=node;
    if(!n||!Number.isFinite(dist[n.id])) break;
    seen[n.id]=1;
    for(const {to,cost} of n.links) {
      const candidate=dist[n.id]+cost;
      if(candidate>=dist[to.id]) continue;
      dist[to.id]=candidate;
      previous[to.id]=n;
    }
  }
  const {a,b,cost}=end.edge;
  let current=dist[a.id]+end.u*cost<=dist[b.id]+(1-end.u)*cost ? a : b;
  const route=[end];
  while(current) {
    route.push(current);
    current=previous[current.id];
  }
  route.push(start,from);
  return route.reverse();
}

export function routeLength(points) {
  return points.reduce((sum,p,i)=>i?sum+distance(points[i-1],p):sum,0);
}
