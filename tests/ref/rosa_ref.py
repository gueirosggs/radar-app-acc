import math
def run(n,R,off,spd=250,rate=3.0,gate_half=5.0):
    ac=[]
    for i in range(n):
        b=i*360/n
        x=R*math.sin(math.radians(b)); y=R*math.cos(math.radians(b))
        crs=(b+180)%360
        gx=-x; gy=-y  # gate do lado oposto, mesma distancia
        ac.append(dict(x=x,y=y,h=crs,tgt=(crs+off)%360,crs=crs,gx=gx,gy=gy,trav=0,phase=1,ok=None))
    dt=1.0/3600; ms=1e9; t=0
    while t<3*R/spd and any(a['ok'] is None for a in ac):
        for a in ac:
            d=(a['tgt']-a['h']+540)%360-180
            step=rate*3600*dt
            a['h']=(a['h']+max(-step,min(step,d)))%360
            a['x']+=spd*dt*math.sin(math.radians(a['h'])); a['y']+=spd*dt*math.cos(math.radians(a['h']))
            a['trav']+=spd*dt
            if a['phase']==1 and a['trav']>=R:   # 2a proa: direto ao centro do gate
                a['phase']=2
                a['tgt']=math.degrees(math.atan2(a['gx']-a['x'],a['gy']-a['y']))%360
            if a['ok'] is None:
                # projecao ao longo do curso original: cruzou a linha do gate?
                ux,uy=math.sin(math.radians(a['crs'])),math.cos(math.radians(a['crs']))
                along=(a['x']-a['gx'])*ux+(a['y']-a['gy'])*uy
                if along>=0:
                    lat=abs(-(a['x']-a['gx'])*uy+(a['y']-a['gy'])*ux)
                    a['ok']=lat<=gate_half
        for i in range(n):
            for j in range(i+1,n):
                ms=min(ms,math.hypot(ac[i]['x']-ac[j]['x'],ac[i]['y']-ac[j]['y']))
        t+=dt
    return ms,sum(1 for a in ac if a['ok'])
for n in (4,8):
  for R in (30,50):
    for off in (10,15,20,30):
      ms,ok=run(n,R,off)
      print(f"{n} anv {R} NM proa1 +{off}°: sep min {ms:.1f} NM | gate {ok}/{n}")
