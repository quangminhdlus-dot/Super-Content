const clamp=(value:number,low:number,high:number)=>Math.min(high,Math.max(low,value));

/** Fractional display position, with velocity and acceleration carried between goals. */
export class ScrollMotion {
  position=0;
  velocity=0;
  acceleration=0;
  active=false;

  reset(position:number){
    this.position=position;
    this.velocity=0;
    this.acceleration=0;
    this.active=false;
  }

  advance(goal:number, elapsedMs:number, smoothing:number, confidence:number) {
    const dt=clamp(elapsedMs,0,40)/1000;
    const distance=goal-this.position;
    if(!dt)return this.position;
    if(Math.abs(distance)<.22&&Math.abs(this.velocity)<1){
      this.reset(goal);
      return this.position;
    }
    this.active=true;
    const direction=Math.sign(distance);
    const response=clamp(smoothing/1750,.14,.35);
    const brake=1550;
    const maxSpeed=310+240*clamp(confidence,0,1);
    const remaining=Math.max(0,Math.abs(distance)-Math.max(0,direction*this.velocity)*.10);
    const desired=direction*Math.min(maxSpeed,Math.sqrt(2*brake*remaining),remaining/response);
    const correction=clamp((desired-this.velocity)/.095,-brake,1250);
    const jerk=10500;
    this.acceleration+=clamp(correction-this.acceleration,-jerk*dt,jerk*dt);
    const velocity=clamp(this.velocity+this.acceleration*dt,-maxSpeed,maxSpeed);
    const step=(this.velocity+velocity)*.5*dt;
    if(direction===0||(Math.sign(step)===direction&&Math.abs(step)>=Math.abs(distance))){
      this.reset(goal);
    }else{
      this.position+=step;
      this.velocity=velocity;
    }
    return this.position;
  }
}
