export const budget={
  materials:[],env:[30,200000,.5],city:[450,1500000,.5],buildings:[700,2500000,.5],
  nature:[400,1500000,.8],vehicles:[350,1200000,1.5],characters:[300,800000,1.5],
  gameplay:[150,200000,1.5],audio:[0,0,.5],ui:[0,0,.5]
};
export const flightBudget={
  engine:[90,530000],env:[35,140000,.35],city:[345,950000,.45],buildings:[780,2950000,.6],
  nature:[320,940000,.65],vehicles:[310,970000,1.1],characters:[175,410000,.65],
  gameplay:[145,230000,.85],materials:[80,210000,.2],audio:[0,0,.4],ui:[0,0,.4]
};
export function areaBudget(name,mode){
  return mode==='flight'||name==='sky_lanes_dusk'||name==='spires_skybridge'?flightBudget:budget
}
