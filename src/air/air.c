// Airflow round the sail: the three-dimensional Navier-Stokes equations for air on a grid (a large-eddy simulation), solved live.
//   * Staggered grid, finest round the sail and stretched towards the edges. The water is a flat wall. The grid travels with the
//     sail and turns with the apparent wind; the air itself is stored as its true velocity over the ground.
//   * Third-order upwind-biased momentum fluxes, Smagorinsky model for eddies smaller than a cell, second order in time.
//   * Pressure from an exact solve every step (eigenvector transforms in x and z, tridiagonal in y), so the flow has no divergence.
//   * The sail is a thin surface of points. Each pushes on the air just enough that none goes through the cloth, and the sum of
//     those pushes is the force on the sail. Air is free to slide along it: the real boundary layer is far thinner than a cell.
// Nothing here says what the flow should look like. Lift, stall, eddies and tip vortices are all results.
// Built for WebAssembly by tools/build_air.sh.
#define EXPORT(n) __attribute__((export_name(#n)))
#define R restrict
typedef float f; typedef double d;
__attribute__((no_builtin("memset"))) void *memset(void *p, int c, unsigned long n) { unsigned char *q=p; while (n--) *q++=(unsigned char)c; return p; }
__attribute__((no_builtin("memcpy"))) void *memcpy(void *p, const void *s, unsigned long n) { unsigned char *q=p; const unsigned char *r=s; while (n--) *q++=*r++; return p; }
#define MX 64
#define SX 72
#define CELLS (SX*(MX+4)*(MX+4))
#define PTS 1400
static f sqf(f x) { return __builtin_sqrtf(x); } static f absf(f x) { return __builtin_fabsf(x); } static f minf(f a, f b) { return a<b?a:b; } static f maxf(f a, f b) { return a>b?a:b; } static int fl_(f x) { return (int)__builtin_floorf(x); }
static f sinp(f x) { x-=6.2831853f*fl_(x/6.2831853f+.5f); f y=1.27323954f*x-.40528473f*x*absf(x); return .225f*(y*absf(y)-y)+y; }
static int nx, ny, nz, SY, SZ, NC, steps, npt; static f h, Cs=.12f, rho=1.215f, cfl=.5f, slip=1, relax=1.6f, noise=.02f, dtp; static int passes=1;
static f U[CELLS], V[CELLS], W[CELLS], P[CELLS], Q_[CELLS], NU[CELLS], RU[2][CELLS], RV[2][CELLS], RW[2][CELLS]; static int cur;
static f xf[MX+5], yf[MX+5], zf[MX+5], dx[MX+4], dy[MX+4], dz[MX+4], cx[MX+4], cy[MX+4], cz[MX+4]; // faces, widths, centre spacing (cx[i] = distance from centre i-1 to i)
static f x0u, y0u, z0u; // origin of the uniform part, and index of its first face
static int iu, ju, ku;
#define ID(i,j,k) (((i)+4)+SX*(((j)+2)+SY*((k)+2)))
static f prof[2*80]; static f io[70000]; static f Ut[MX+4], Wt[MX+4], Uo[MX+4], Wo[MX+4]; static f om, fvx, fvz; // frame: turning rate and velocity along its own axes
static unsigned rs=12345; static f rnd(void) { rs=rs*1664525u+1013904223u; return (rs>>8)*1.1920929e-7f-1; }
// ---- grid ----
static d ex[MX*MX], ez[MX*MX]; static f Tx[MX*MX], Bx[MX*MX], Tz[MX*MX], Bz[MX*MX], lx[MX], lz[MX], cpv[CELLS/1], den[CELLS/1];
static void eig(int n, d *A, d *E) { for (int i=0;i<n*n;i++) E[i]=0; for (int i=0;i<n;i++) E[i*n+i]=1; for (int s=0;s<40;s++) { d off=0; for (int p=0;p<n;p++) for (int q=p+1;q<n;q++) { d a=A[p*n+q]; off+=a*a; if (a*a<1e-26) continue; d t=(A[q*n+q]-A[p*n+p])/(2*a), u=(t>=0?1:-1)/((t>=0?t:-t)+__builtin_sqrt(t*t+1)), c=1/__builtin_sqrt(u*u+1), v=u*c; for (int k=0;k<n;k++) { d x=A[k*n+p], y=A[k*n+q]; A[k*n+p]=c*x-v*y; A[k*n+q]=v*x+c*y; } for (int k=0;k<n;k++) { d x=A[p*n+k], y=A[q*n+k]; A[p*n+k]=c*x-v*y; A[q*n+k]=v*x+c*y; } for (int k=0;k<n;k++) { d x=E[k*n+p], y=E[k*n+q]; E[k*n+p]=c*x-v*y; E[k*n+q]=v*x+c*y; } } if (off<1e-20) break; } }
static d Am[MX*MX];
static void axis(int n, const f *w, const f *c, int dirEnd, f *T, f *B, f *lam) { for (int i=0;i<n*n;i++) Am[i]=0; static d E[MX*MX]; for (int i=0;i<n;i++) { d lo=i>0?1/(d)c[i]:0, hi=i<n-1?1/(d)c[i+1]:(dirEnd?2/(d)w[n-1]:0); Am[i*n+i]=-(lo+hi)/w[i]; if (i<n-1) { d v=hi/__builtin_sqrt((d)w[i]*w[i+1]); Am[i*n+i+1]=Am[(i+1)*n+i]=v; } } eig(n,Am,E); for (int k=0;k<n;k++) { lam[k]=Am[k*n+k]; for (int i=0;i<n;i++) { d s=__builtin_sqrt((d)w[i]); T[i*MX+k]=E[i*n+k]*s; B[k*MX+i]=E[i*n+k]/s; } } }
static int lay(f *F, f *w, f *c, int nl, int nc, int nr, f o, f g) { int n=nl+nc+nr; F[nl]=o; f s=h; for (int i=nl;i<nl+nc;i++) F[i+1]=F[i]+h; for (int i=nl;i>0;i--) { s*=g; F[i-1]=F[i]-s; } s=h; for (int i=nl+nc;i<n;i++) { s*=g; F[i+1]=F[i]+s; } for (int i=0;i<n;i++) w[i]=F[i+1]-F[i]; c[0]=w[0]; c[n]=w[n-1]; for (int i=1;i<n;i++) c[i]=.5f*(w[i]+w[i-1]); return n; }
// cell size; for each axis the number of stretched cells before, uniform cells, stretched cells after; start of the uniform part; growth
EXPORT(init) int init(f hh, int xl, int xc, int xr, f xo, int yl, int yc, int yr, f yo, int zl, int zc, int zr, f zo, f g) { h=hh; nx=lay(xf,dx,cx,xl,xc,xr,xo,g); ny=lay(yf,dy,cy,yl,yc,yr,yo,g); nz=lay(zf,dz,cz,zl,zc,zr,zo,g); if (nx>MX||ny>MX||nz>MX) return 0; if (yl>0) { f s=yo/(yo-yf[0]); for (int j=0;j<yl;j++) yf[j]=yo-(yo-yf[j])*s; for (int j=0;j<ny;j++) dy[j]=yf[j+1]-yf[j]; cy[0]=dy[0]; for (int j=1;j<ny;j++) cy[j]=.5f*(dy[j]+dy[j-1]); }
  iu=xl; ju=yl; ku=zl; x0u=xo; y0u=yo; z0u=zo; SY=ny+4; SZ=SX*SY; NC=SZ*(nz+4); if (NC>CELLS) return 0; steps=0; npt=0; cur=0; dtp=0; for (int i=0;i<NC;i++) U[i]=V[i]=W[i]=P[i]=NU[i]=RU[0][i]=RU[1][i]=RV[0][i]=RV[1][i]=RW[0][i]=RW[1][i]=0;
  axis(nx,dx,cx,1,Tx,Bx,lx); axis(nz,dz,cz,0,Tz,Bz,lz); for (int k=0;k<nz;k++) for (int i=0;i<nx;i++) { f l=lx[i]+lz[k], pv=0; for (int j=0;j<ny;j++) { f lo=j>0?1/(cy[j]*dy[j]):0, hi=j<ny-1?1/(cy[j+1]*dy[j]):0, b=-(lo+hi)+l, m=1/(b-lo*pv); pv=hi*m; den[i+MX*(j+ny*k)]=m; cpv[i+MX*(j+ny*k)]=pv; } } return nx*ny*nz; }
EXPORT(tune) void tune(f cs, f c, f sl, f rx, f nz_, int ps) { Cs=cs; cfl=c; slip=sl; relax=rx; noise=nz_; passes=ps; }
EXPORT(buf) f *buf(void) { return io; } EXPORT(profile) f *profile(void) { return prof; }
static void target(void) { for (int j=0;j<ny;j++) { f y=(yf[j]+yf[j+1])*.5f*5; int i=y>78?78:(int)y; f t=y-i; if (t>1) t=1; Ut[j]=prof[2*i]+(prof[2*i+2]-prof[2*i])*t; Wt[j]=prof[2*i+1]+(prof[2*i+3]-prof[2*i+1])*t; } }
EXPORT(fill) void fill(void) { target(); for (int k=-2;k<nz+2;k++) for (int j=-2;j<ny+2;j++) { int q=j<0?0:j>=ny?ny-1:j; for (int i=-2;i<nx+2;i++) { int c=ID(i,j,k); U[c]=Ut[q]; V[c]=0; W[c]=Wt[q]; P[c]=0; } } for (int j=0;j<ny;j++) { Uo[j]=Ut[j]; Wo[j]=Wt[j]; } }
static void bc(void) {
  for (int k=0;k<nz;k++) for (int j=0;j<ny;j++) { int a=ID(0,j,k), b=ID(nx-1,j,k); U[a]=U[a-1]=U[a-2]=Ut[j]; V[a-1]=V[a-2]=0; W[a-1]=W[a-2]=Wt[j]; U[b+2]=U[b+3]=U[b+1]; V[b+1]=V[b+2]=V[b]; W[b+1]=W[b+2]=W[b]; }
  for (int k=0;k<nz;k++) for (int i=-2;i<nx+3;i++) { int a=ID(i,0,k), b=ID(i,ny-1,k), s=SX; U[a-s]=U[a-2*s]=U[a]; W[a-s]=W[a-2*s]=W[a]; V[a]=0; V[a-s]=-V[a+s]; V[a-2*s]=-V[a+2*s]; U[b+s]=U[b+2*s]=U[b]; W[b+s]=W[b+2*s]=W[b]; V[b+s]=0; V[b+2*s]=-V[b]; }
  for (int j=-2;j<ny+2;j++) { int q=j<0?0:j>=ny?ny-1:j; for (int i=-2;i<nx+3;i++) { int a=ID(i,j,0), b=ID(i,j,nz-1), s=SZ; U[a-s]=U[a-2*s]=U[a]; V[a-s]=V[a-2*s]=V[a]; W[a]=W[a-s]=W[a-2*s]=Wt[q]; U[b+s]=U[b+2*s]=U[b]; V[b+s]=V[b+2*s]=V[b]; W[b+s]=W[b+2*s>=NC?b+s:b+2*s]=Wt[q]; } }
}
static void smag(void) { f c0=Cs*Cs; for (int k=0;k<nz;k++) for (int j=0;j<ny;j++) { int o=ID(0,j,k); f *R u=U+o, *R v=V+o, *R w=W+o, *R n=NU+o; f iy=1/dy[j], iz=1/dz[k], yz=dy[j]*dz[k]; for (int i=0;i<nx;i++) { f ix=1/dx[i], a=(u[i+1]-u[i])*ix, b=(v[i+SX]-v[i])*iy, e=(w[i+SZ]-w[i])*iz; const int Y=SX, Z=SZ; f p=.25f*((u[i+Y]+u[i+Y+1]-u[i-Y]-u[i-Y+1])*iy+(v[i+1]+v[i+1+Y]-v[i-1]-v[i-1+Y])*ix), q=.25f*((u[i+Z]+u[i+Z+1]-u[i-Z]-u[i-Z+1])*iz+(w[i+1]+w[i+1+Z]-w[i-1]-w[i-1+Z])*ix), r=.25f*((v[i+Z]+v[i+Z+Y]-v[i-Z]-v[i-Z+Y])*iz+(w[i+Y]+w[i+Y+Z]-w[i-Y]-w[i-Y+Z])*iy); f D=yz*dx[i]; n[i]=c0*sqf(2*(a*a+b*b+e*e)+p*p+q*q+r*r)*D; } }
  // D is a volume here; bring it to a length squared with a cube root taken once per cell row
}
static f cbr(f x) { union { f v; unsigned i; } u={x}; u.i=u.i/3+709921077u; f y=u.v; y=(2*y+x/(y*y))/3; y=(2*y+x/(y*y))/3; return y; } static f d2[MX+4];
static inline f face(f a, f b, f c, f e, f s) { f p=(-a+6*b+3*c)*.125f, m=(-e+6*c+3*b)*.125f; return s*(s>0?p:m); }
// momentum flux divergence for one velocity component o, whose cell faces lie half a cell back along axis cx_
static f FY[SX], FZ[MX+4][SX];
static void rhs(const f *R o, f *R out, int ax) {
  const int me = ax==0?1:ax==1?SX:SZ; const int i0=ax==0?1:0, j0=ax==1?1:0, k0=ax==2?1:0; const f *wx=ax==0?cx:dx, *wy=ax==1?cy:dy, *wz=ax==2?cz:dz;
  for (int k=k0-1;k<nz;k++) { f zc=.5f*(zf[k<0?0:k]+zf[(k<0?0:k)+1]); if (ax==2) zc=zf[k<0?0:k]; for (int j=j0-1;j<ny;j++) { int c=ID(0,j,k); const f *R q=o+c, *R u=U+c, *R v=V+c, *R w=W+c, *R n=NU+c; f *R fz=FZ[j+1]; static f G[SX], Hh[SX];
      f iyn=1/(ax==1?dy[j<0?0:j]:cy[j+1]), izn=1/(ax==2?dz[k<0?0:k]:cz[k+1]);
      // flux through the far z face
      if (j>=j0) { if (ax==2) for (int i=i0;i<nx;i++) { f s=.5f*(w[i]+w[i+SZ])-fvz-om*(.5f*(xf[i]+xf[i+1])); G[i]=face(q[i-SZ],q[i],q[i+SZ],q[i+2*SZ],s)-n[i]*(q[i+SZ]-q[i])*izn; }
        else for (int i=i0;i<nx;i++) { f X=ax==0?xf[i]:.5f*(xf[i]+xf[i+1]); f s=.5f*(w[i+SZ]+w[i+SZ-me])-fvz-om*X; G[i]=face(q[i-SZ],q[i],q[i+SZ],q[i+2*SZ],s)-.5f*(n[i]+n[i+SZ])*(q[i+SZ]-q[i])*izn; } if (k<k0) { for (int i=i0;i<nx;i++) fz[i]=G[i]; continue; } } else if (k<k0) continue;
      // far y face
      if (ax==1) for (int i=i0;i<nx;i++) { f s=.5f*(v[i]+v[i+SX]); Hh[i]=face(q[i-SX],q[i],q[i+SX],q[i+2*SX],s)-n[i]*(q[i+SX]-q[i])*iyn; } else for (int i=i0;i<nx;i++) { f s=.5f*(v[i+SX]+v[i+SX-me]); Hh[i]=face(q[i-SX],q[i],q[i+SX],q[i+2*SX],s)-.5f*(n[i]+n[i+SX])*(q[i+SX]-q[i])*iyn; }
      if (j<j0) { for (int i=i0;i<nx;i++) FY[i]=Hh[i]; continue; }
      static f Fx[SX]; f fx=fvx-om*zc; if (ax==0) for (int i=0;i<nx;i++) { f s=.5f*(u[i]+u[i+1])-fx; Fx[i+1]=face(q[i-1],q[i],q[i+1],q[i+2],s)-n[i]*(q[i+1]-q[i])/dx[i]; } else for (int i=-1;i<nx;i++) { f s=.5f*(u[i+1]+u[i+1-me])-fx; Fx[i+1]=face(q[i-1],q[i],q[i+1],q[i+2],s)-.5f*(n[i]+n[i+1])*(q[i+1]-q[i])/cx[i+1]; }
      f *R r=out+c; f iy=1/wy[j], iz=1/wz[k]; if (ax==0) for (int i=i0;i<nx;i++) r[i]=(Fx[i]-Fx[i+1])/cx[i]+(FY[i]-Hh[i])*iy+(fz[i]-G[i])*iz + om*.25f*(w[i]+w[i+SZ]+w[i-1]+w[i-1+SZ]); else for (int i=i0;i<nx;i++) r[i]=(Fx[i]-Fx[i+1])/dx[i]+(FY[i]-Hh[i])*iy+(fz[i]-G[i])*iz;
      if (ax==2) for (int i=i0;i<nx;i++) r[i]-=om*.25f*(u[i]+u[i+1]+u[i-SZ]+u[i+1-SZ]);
      for (int i=i0;i<nx;i++) { FY[i]=Hh[i]; fz[i]=G[i]; } } } (void)wx;
}
// exact pressure solve; adds the result to P and makes the velocity divergence-free
static f A1[MX*MX*MX], A2[MX*MX*MX];
static void project(f dt) { f idt=1/dt;
  for (int k=0;k<nz;k++) for (int j=0;j<ny;j++) { int c=ID(0,j,k); f *R u=U+c, *R v=V+c, *R w=W+c; f iy=1/dy[j], iz=1/dz[k]; static f q[MX]; for (int i=0;i<nx;i++) q[i]=((u[i+1]-u[i])/dx[i]+(v[i+SX]-v[i])*iy+(w[i+SZ]-w[i])*iz)*idt; f *R a=A1+MX*(j+ny*k); for (int i=0;i<nx;i++) a[i]=0; for (int m=0;m<nx;m++) { f s=q[m]; const f *R t=Tx+m*MX; for (int i=0;i<nx;i++) a[i]+=s*t[i]; } }
  for (int j=0;j<ny;j++) for (int k=0;k<nz;k++) { f *R b=A2+MX*(j+ny*k); for (int i=0;i<nx;i++) b[i]=0; for (int m=0;m+1<nz;m+=2) { const f *R a=A1+MX*(j+ny*m), *R a2=A1+MX*(j+ny*(m+1)); f s=Tz[m*MX+k], s2=Tz[(m+1)*MX+k]; for (int i=0;i<nx;i++) b[i]+=s*a[i]+s2*a2[i]; } if (nz&1) { const f *R a=A1+MX*(j+ny*(nz-1)); f s=Tz[(nz-1)*MX+k]; for (int i=0;i<nx;i++) b[i]+=s*a[i]; } }
  for (int k=0;k<nz;k++) { for (int j=0;j<ny;j++) { f *R b=A2+MX*(j+ny*k), *R m=den+MX*(j+ny*k); f lo=j>0?1/(cy[j]*dy[j]):0; if (j) for (int i=0;i<nx;i++) b[i]=(b[i]-lo*b[i-MX])*m[i]; else for (int i=0;i<nx;i++) b[i]*=m[i]; } for (int j=ny-2;j>=0;j--) { f *R b=A2+MX*(j+ny*k), *R g=cpv+MX*(j+ny*k); for (int i=0;i<nx;i++) b[i]-=g[i]*b[i+MX]; } }
  for (int j=0;j<ny;j++) for (int k=0;k<nz;k++) { f *R b=A1+MX*(j+ny*k); for (int i=0;i<nx;i++) b[i]=0; for (int m=0;m+1<nz;m+=2) { const f *R a=A2+MX*(j+ny*m), *R a2=A2+MX*(j+ny*(m+1)); f s=Bz[m*MX+k], s2=Bz[(m+1)*MX+k]; for (int i=0;i<nx;i++) b[i]+=s*a[i]+s2*a2[i]; } if (nz&1) { const f *R a=A2+MX*(j+ny*(nz-1)); f s=Bz[(nz-1)*MX+k]; for (int i=0;i<nx;i++) b[i]+=s*a[i]; } }
  for (int k=0;k<nz;k++) for (int j=0;j<ny;j++) { f *R a=A1+MX*(j+ny*k), *R q=Q_+ID(0,j,k); static f t[MX]; for (int i=0;i<nx;i++) t[i]=0; for (int m=0;m<nx;m++) { f s=a[m]; const f *R b=Bx+m*MX; for (int i=0;i<nx;i++) t[i]+=s*b[i]; } for (int i=0;i<nx;i++) q[i]=t[i]; }
  for (int k=0;k<nz;k++) for (int j=0;j<ny;j++) { int c=ID(0,j,k); f *R u=U+c, *R v=V+c, *R w=W+c, *R q=Q_+c, *R p=P+c; for (int i=1;i<nx;i++) u[i]-=dt*(q[i]-q[i-1])/cx[i]; u[nx]+=dt*2*q[nx-1]/dx[nx-1]; if (j) { f s=dt/cy[j]; for (int i=0;i<nx;i++) v[i]-=s*(q[i]-q[i-SX]); } if (k) { f s=dt/cz[k]; for (int i=0;i<nx;i++) w[i]-=s*(q[i]-q[i-SZ]); } for (int i=0;i<nx;i++) p[i]+=q[i]; }
}
static void gradP(f dt) { for (int k=0;k<nz;k++) for (int j=0;j<ny;j++) { int c=ID(0,j,k); f *R u=U+c, *R v=V+c, *R w=W+c, *R q=P+c; for (int i=1;i<nx;i++) u[i]-=dt*(q[i]-q[i-1])/cx[i]; u[nx]+=dt*2*q[nx-1]/dx[nx-1]; if (j) { f s=dt/cy[j]; for (int i=0;i<nx;i++) v[i]-=s*(q[i]-q[i-SX]); } if (k) { f s=dt/cz[k]; for (int i=0;i<nx;i++) w[i]-=s*(q[i]-q[i-SZ]); } } }
// ---- the sail ----
typedef struct { f x, y, z; } V3; static V3 L[PTS], N_[PTS], LV_[PTS], Fp[PTS]; static f La[PTS], jump[PTS]; static f resid, Fs[3], Ms[3];
static f phi(f r) { r=absf(r); return r<.5f?(1+sqf(1-3*r*r))*.33333333f:r<1.5f?(5-3*r-sqf(maxf(0,1-3*(1-r)*(1-r))))*.16666667f:0; }
static int wts(V3 p, f ox, f oy, f oz, int *b, f *a) { f X=(p.x-x0u)/h-ox, Y=(p.y-y0u)/h-oy, Z=(p.z-z0u)/h-oz; b[0]=fl_(X+.5f)-1; b[1]=fl_(Y+.5f)-1; b[2]=fl_(Z+.5f)-1; for (int m=0;m<3;m++) { a[m]=phi(b[0]+m-X); a[3+m]=phi(b[1]+m-Y); a[6+m]=phi(b[2]+m-Z); } b[0]+=iu; b[1]+=ju; b[2]+=ku; return b[0]>0&&b[1]>0&&b[2]>0&&b[0]<nx-3&&b[1]<ny-3&&b[2]<nz-3; }
static f get(const f *A, const int *b, const f *a) { f s=0; for (int k=0;k<3;k++) for (int j=0;j<3;j++) { const f *q=A+ID(b[0],b[1]+j,b[2]+k); s+=a[3+j]*a[6+k]*(a[0]*q[0]+a[1]*q[1]+a[2]*q[2]); } return s; }
static void addto(f *A, const int *b, const f *a, f v) { for (int k=0;k<3;k++) for (int j=0;j<3;j++) { f *q=A+ID(b[0],b[1]+j,b[2]+k), s=v*a[3+j]*a[6+k]; q[0]+=s*a[0]; q[1]+=s*a[1]; q[2]+=s*a[2]; } }
// m points in the buffer: position, normal, area, velocity (10 numbers each), already in grid axes
EXPORT(sail) void sail(int m) { if (m>PTS) m=PTS; if (m!=npt) for (int i=0;i<PTS;i++) Fp[i]=(V3){0,0,0}; npt=m; for (int i=0;i<m;i++) { f *b=io+10*i; L[i]=(V3){b[0],b[1],b[2]}; N_[i]=(V3){b[3],b[4],b[5]}; La[i]=b[6]; LV_[i]=(V3){b[7],b[8],b[9]}; } }
static void spread(int i, V3 v) { int b[3]; f a[9], s=La[i]/(h*h); if (wts(L[i],0,.5f,.5f,b,a)) addto(U,b,a,v.x*s); if (wts(L[i],.5f,0,.5f,b,a)) addto(V,b,a,v.y*s); if (wts(L[i],.5f,.5f,0,b,a)) addto(W,b,a,v.z*s); }
static V3 at3(V3 p) { int b[3]; f a[9]; V3 r={0,0,0}; if (wts(p,0,.5f,.5f,b,a)) r.x=get(U,b,a); if (wts(p,.5f,0,.5f,b,a)) r.y=get(V,b,a); if (wts(p,.5f,.5f,0,b,a)) r.z=get(W,b,a); return r; }
static void push(f dt, int old) { if (old) { for (int i=0;i<npt;i++) { f n=(Fp[i].x*N_[i].x+Fp[i].y*N_[i].y+Fp[i].z*N_[i].z); if (slip>.5f) Fp[i]=(V3){n*N_[i].x,n*N_[i].y,n*N_[i].z}; spread(i,(V3){Fp[i].x*dt,Fp[i].y*dt,Fp[i].z*dt}); } return; }
  static V3 dv[PTS]; resid=0; f A=0; for (int i=0;i<npt;i++) { V3 q=at3(L[i]); q.x-=LV_[i].x; q.y-=LV_[i].y; q.z-=LV_[i].z; f n=q.x*N_[i].x+q.y*N_[i].y+q.z*N_[i].z; resid+=n*n*La[i]; A+=La[i]; V3 t={n*N_[i].x,n*N_[i].y,n*N_[i].z}; if (slip<1) { f s=1-slip; t.x+=s*(q.x-t.x); t.y+=s*(q.y-t.y); t.z+=s*(q.z-t.z); } dv[i]=(V3){-relax*t.x,-relax*t.y,-relax*t.z}; } resid=sqf(resid/maxf(A,1e-6f)); for (int i=0;i<npt;i++) { spread(i,dv[i]); Fp[i].x+=dv[i].x/dt; Fp[i].y+=dv[i].y/dt; Fp[i].z+=dv[i].z/dt; } }
static f umax(void) { f m=0; for (int k=0;k<nz;k++) for (int j=0;j<ny;j++) { int c=ID(0,j,k); f *R u=U+c, *R v=V+c, *R w=W+c; f iy=1/dy[j], iz=1/dz[k], r=0; for (int i=0;i<nx;i++) { f s=absf(u[i]-fvx)/dx[i]+absf(v[i])*iy+absf(w[i]-fvz)*iz; r=s>r?s:r; } m=maxf(m,r); } return m; }
EXPORT(limit) f limit(f w, f vx, f vz) { om=w; fvx=vx; fvz=vz; bc(); return cfl/maxf(umax(),1e-3f); } // longest step that is safe now
// One time step. w: turning rate of the grid axes; vx,vz: velocity of the grid over the ground along those axes. Returns the step taken.
EXPORT(step) f step(f dtmax, f w, f vx, f vz) { om=w; fvx=vx; fvz=vz; target(); for (int j=0;j<ny;j++) { f a=Ut[j]-Uo[j], b=Wt[j]-Wo[j]; Uo[j]=Ut[j]; Wo[j]=Wt[j]; if (absf(a)+absf(b)<1e-7f) continue; for (int k=0;k<nz;k++) { int c=ID(0,j,k); for (int i=0;i<=nx;i++) { U[c+i]+=a; W[c+i]+=b; } } }
  bc(); f dt=minf(dtmax, cfl/maxf(umax(),1e-3f)); if (noise>0) { f s=noise*absf(Ut[ny-1]-fvx); for (int k=1;k<nz;k++) for (int j=1;j<ny;j++) { int c=ID(1,j,k); V[c]+=s*rnd(); W[c]+=s*rnd(); } }
  smag(); for (int k=0;k<nz;k++) for (int j=0;j<ny;j++) { f *R n=NU+ID(0,j,k); f yz=dy[j]*dz[k]; if (k==0||dy[j]!=dy[j-1]||j==0||dz[k]!=dz[k-1]) for (int i=0;i<nx;i++) d2[i]=1/cbr(yz*dx[i]); for (int i=0;i<nx;i++) n[i]*=d2[i]; n[-1]=n[0]; n[nx]=n[nx-1]; } for (int k=0;k<nz;k++) for (int i=-1;i<=nx;i++) { NU[ID(i,-1,k)]=NU[ID(i,0,k)]; NU[ID(i,ny,k)]=NU[ID(i,ny-1,k)]; } for (int j=-1;j<=ny;j++) for (int i=-1;i<=nx;i++) { NU[ID(i,j,-1)]=NU[ID(i,j,0)]; NU[ID(i,j,nz)]=NU[ID(i,j,nz-1)]; }
  int o=cur^1; rhs(U,RU[o],0); rhs(V,RV[o],1); rhs(W,RW[o],2); f r=dtp>0?.5f*minf(dt/dtp,1.5f):0, a=dt*(1+r), b=-dt*r; for (int k=0;k<nz;k++) for (int j=0;j<ny;j++) { int c=ID(0,j,k); f *R u=U+c, *R p=RU[o]+c, *R q=RU[cur]+c; u[nx]-=dt*maxf(0,Ut[j]-fvx)*(u[nx]-u[nx-1])/dx[nx-1]; for (int i=1;i<nx;i++) u[i]+=a*p[i]+b*q[i]; u=V+c; p=RV[o]+c; q=RV[cur]+c; if (j) for (int i=0;i<nx;i++) u[i]+=a*p[i]+b*q[i]; u=W+c; p=RW[o]+c; q=RW[cur]+c; if (k) for (int i=0;i<nx;i++) u[i]+=a*p[i]+b*q[i]; } cur=o;
  gradP(dt); push(dt,1); for (int s=0;s<passes;s++) { push(dt,0); project(dt); } dtp=dt; steps++;
  Fs[0]=Fs[1]=Fs[2]=Ms[0]=Ms[1]=Ms[2]=0; for (int i=0;i<npt;i++) { f s=-rho*La[i]*h; V3 F={Fp[i].x*s,Fp[i].y*s,Fp[i].z*s}, p=L[i]; Fs[0]+=F.x; Fs[1]+=F.y; Fs[2]+=F.z; Ms[0]+=p.y*F.z-p.z*F.y; Ms[1]+=p.z*F.x-p.x*F.z; Ms[2]+=p.x*F.y-p.y*F.x; jump[i]=(F.x*N_[i].x+F.y*N_[i].y+F.z*N_[i].z)/La[i]; } return dt; }
EXPORT(out) void out(f *o) { for (int i=0;i<3;i++) { o[i]=Fs[i]; o[3+i]=Ms[i]; } o[6]=resid; o[7]=steps; bc(); f m=0, s=0; for (int k=0;k<nz;k++) for (int j=0;j<ny;j++) for (int i=0;i<nx;i++) { int c=ID(i,j,k); f v=absf((U[c+1]-U[c])/dx[i]+(V[c+SX]-V[c])/dy[j]+(W[c+SZ]-W[c])/dz[k]); m=maxf(m,v); s+=v; } o[8]=m*h; }
EXPORT(jumps) f *jumps(void) { return jump; } EXPORT(faces) f *faces(int a) { return a==0?xf:a==1?yf:zf; } EXPORT(field) f *field(int a) { return a==0?U:a==1?V:a==2?W:P; }
// velocity anywhere in the grid, by linear interpolation of each component where it is stored
static int loc(const f *F, int n, f x, int u0, f o, f *t) { f q=(x-o)/h+u0; int i; if (q>=u0) { i=(int)q; if (i<n && F[i]<=x+1e-6f && F[i+1]>=x-1e-6f) { *t=(x-F[i])/(F[i+1]-F[i]); return i; } } int a=0, b=n; if (x<=F[0]) { *t=0; return 0; } if (x>=F[n]) { *t=1; return n-1; } while (b-a>1) { int m=(a+b)>>1; if (F[m]<=x) a=m; else b=m; } *t=(x-F[a])/(F[a+1]-F[a]); return a; }
static f tri(const f *A, int i, int j, int k, f a, f b, f c) { const f *q=A+ID(i,j,k); f p=q[0]+(q[1]-q[0])*a, r=q[SX]+(q[SX+1]-q[SX])*a, s=q[SZ]+(q[SZ+1]-q[SZ])*a, t=q[SZ+SX]+(q[SZ+SX+1]-q[SZ+SX])*a; p+=(r-p)*b; s+=(t-s)*b; return p+(s-p)*c; }
static V3 vel(V3 p) { f a,b,c; int i=loc(xf,nx,p.x,iu,x0u,&a), j=loc(yf,ny,p.y,ju,y0u,&b), k=loc(zf,nz,p.z,ku,z0u,&c); f a2=a-.5f,b2=b-.5f,c2=c-.5f; int i2=i,j2=j,k2=k; if (a2<0) { a2+=1; i2--; } if (b2<0) { b2+=1; j2--; } if (c2<0) { c2+=1; k2--; } return (V3){ tri(U,i,j2,k2,a,b2,c2), tri(V,i2,j,k2,a2,b,c2), tri(W,i2,j2,k,a2,b2,c) }; }
EXPORT(velocity) void velocity(f *p, f *o, int n) { bc(); for (int i=0;i<n;i++) { V3 v=vel((V3){p[3*i],p[3*i+1],p[3*i+2]}); o[3*i]=v.x; o[3*i+1]=v.y; o[3*i+2]=v.z; } }
// ---- drawing: tracers carried by the calculated flow ----
#define TR 7000
static f UM[CELLS], VM[CELLS], WM[CELLS]; static int haveM; static unsigned char nearC[CELLS]; static V3 Pt[TR], Pv[TR]; static int crossed, nearSteps; static f topSpeed;
// running average of the flow past the grid, which is what streamlines are drawn from: in unsteady flow a single instant has no meaning as a picture of where air goes
EXPORT(average) void average(f a) { if (!haveM) a=1; haveM=1; for (int k=0;k<nz;k++) { f zc=.5f*(zf[k]+zf[k+1]); for (int j=0;j<ny+1;j++) { int c=ID(-1,j,k); f *R u=U+c, *R v=V+c, *R w=W+c, *R x=UM+c, *R y=VM+c, *R z=WM+c; f s=fvx-om*zc; for (int i=0;i<nx+3;i++) { f X=i<1?xf[0]:i>nx?xf[nx]:.5f*(xf[i-1]+xf[i]); x[i]+=a*(u[i]-s-x[i]); y[i]+=a*(v[i]-y[i]); z[i]+=a*(w[i]-fvz-om*X-z[i]); } } } for (int j=-1;j<ny+1;j++) for (int i=-1;i<nx+2;i++) { int a0=ID(i,j,0), b0=ID(i,j,nz-1), s=SZ; UM[a0-s]=UM[a0]; VM[a0-s]=VM[a0]; WM[a0-s]=WM[a0]; UM[b0+s]=UM[b0]; VM[b0+s]=VM[b0]; WM[b0+s]=WM[b0]; } for (int k=-1;k<nz+1;k++) for (int i=-1;i<nx+2;i++) { int a0=ID(i,0,k); UM[a0-SX]=UM[a0]; WM[a0-SX]=WM[a0]; VM[a0-SX]=-VM[a0+SX]; } }
EXPORT(forget) void forget(void) { haveM=0; }
static V3 velM(V3 p) { f a,b,c; int i=loc(xf,nx,p.x,iu,x0u,&a), j=loc(yf,ny,p.y,ju,y0u,&b), k=loc(zf,nz,p.z,ku,z0u,&c); f a2=a-.5f,b2=b-.5f,c2=c-.5f; int i2=i,j2=j,k2=k; if (a2<0) { a2+=1; i2--; } if (b2<0) { b2+=1; j2--; } if (c2<0) { c2+=1; k2--; } return (V3){ tri(UM,i,j2,k2,a,b2,c2), tri(VM,i2,j,k2,a2,b,c2), tri(WM,i2,j2,k,a2,b2,c) }; }
EXPORT(mark) void mark(void) { for (int i=0;i<NC;i++) nearC[i]=0; for (int m=0;m<npt;m++) { int i=fl_((L[m].x-x0u)/h)+iu, j=fl_((L[m].y-y0u)/h)+ju, k=fl_((L[m].z-z0u)/h)+ku; for (int c=-1;c<2;c++) for (int b=-1;b<2;b++) for (int a=-1;a<2;a++) { int x=i+a,y=j+b,z=k+c; if (x>=0&&y>=0&&z>=0&&x<nx&&y<ny&&z<nz) nearC[ID(x,y,z)]=1; } } }
// how fast the air is spinning at a point (size of the curl), from the grid cells around it
static f curl(const f *u, const f *v, const f *w, V3 p) { f t; int i=loc(xf,nx,p.x,iu,x0u,&t), j=loc(yf,ny,p.y,ju,y0u,&t), k=loc(zf,nz,p.z,ku,z0u,&t); if (i<1||i>nx-2||j>ny-2||k<1||k>nz-2) return 0; int c=ID(i,j,k); if (j<1) c+=SX, j=1; f X=.25f/dx[i], Y=.25f/dy[j], Z=.25f/dz[k];
  f a=(w[c+SX]+w[c+SX+SZ]-w[c-SX]-w[c-SX+SZ])*Y-(v[c+SZ]+v[c+SZ+SX]-v[c-SZ]-v[c-SZ+SX])*Z, b=(u[c+SZ]+u[c+SZ+1]-u[c-SZ]-u[c-SZ+1])*Z-(w[c+1]+w[c+1+SZ]-w[c-1]-w[c-1+SZ])*X, d=(v[c+1]+v[c+1+SX]-v[c-1]-v[c-1+SX])*X-(u[c+SX]+u[c+SX+1]-u[c-SX]-u[c-SX+1])*Y; return sqf(a*a+b*b+d*d); }
// Air cannot pass through the cloth. The solver enforces that at the scale of a cell; a tracer whose step would still take it through is
// slid along the surface instead, and counted.
static V3 keep(V3 a, V3 b) { f t; int i=loc(xf,nx,b.x,iu,x0u,&t), j=loc(yf,ny,b.y,ju,y0u,&t), k=loc(zf,nz,b.z,ku,z0u,&t); if (!nearC[ID(i,j,k)]) return b; nearSteps++; for (int m=0;m<npt;m++) { V3 n=N_[m]; f ax=a.x-L[m].x, ay=a.y-L[m].y, az=a.z-L[m].z, bx=b.x-L[m].x, by=b.y-L[m].y, bz=b.z-L[m].z, s=ax*n.x+ay*n.y+az*n.z, e=bx*n.x+by*n.y+bz*n.z; if (s*e>=0) continue; f q=s/(s-e), cx_=ax+(bx-ax)*q, cy_=ay+(by-ay)*q, cz_=az+(bz-az)*q; if (cx_*cx_+cy_*cy_+cz_*cz_>.55f*La[m]) continue; crossed++; f d=(s>0?.03f:-.03f)-e; b.x+=n.x*d; b.y+=n.y*d; b.z+=n.z*d; return b; } return b; }
EXPORT(counts) int counts(int w) { int r=w?nearSteps:crossed; if (w) nearSteps=0; else crossed=0; return r; }
// streamlines: n seeds in the buffer (x,y,z); writes n*m vertices of x,y,z,speed,travel time,spin from offset 6000
EXPORT(lines) void lines(int n, int m, f ds) { f *o=io+6000; for (int l=0;l<n;l++) { V3 p={io[3*l],io[3*l+1],io[3*l+2]}; f t=0; int dead=0; for (int i=0;i<m;i++) { V3 v=velM(p); f s=sqf(v.x*v.x+v.y*v.y+v.z*v.z); *o++=p.x; *o++=p.y; *o++=p.z; *o++=dead?-1:s; *o++=t; *o++=dead?0:curl(UM,VM,WM,p); if (dead) continue; if (s<1e-3f || p.x>xf[nx]-.1f || p.x<xf[0] || p.z<zf[0]+.1f || p.z>zf[nz]-.1f) { dead=1; continue; } f g=.5f*ds/s; V3 q={p.x+v.x*g,p.y+v.y*g,p.z+v.z*g}; V3 w=velM(q); f r=sqf(w.x*w.x+w.y*w.y+w.z*w.z)+1e-6f; V3 e={p.x+w.x*ds/r,p.y+w.y*ds/r,p.z+w.z*ds/r}; if (e.y<.05f) e.y=.05f; t+=ds/r; p=keep(p,e); } } }
EXPORT(tracers) f *tracers(void) { return &Pt[0].x; } EXPORT(tracerV) f *tracerV(void) { return &Pv[0].x; }
// carry n smoke particles along for one step of the flow, relative to the moving, turning grid
EXPORT(advect) void advect(int n, f dt) { for (int i=0;i<n;i++) { V3 p=Pt[i]; if (p.y<-50) continue; V3 v=vel(p); v.x-=fvx-om*p.z; v.z-=fvz+om*p.x; V3 o=Pv[i]; if (o.y<-50) o=v; V3 q={p.x+dt*(1.5f*v.x-.5f*o.x),p.y+dt*(1.5f*v.y-.5f*o.y),p.z+dt*(1.5f*v.z-.5f*o.z)}; if (q.y<.03f) q.y=.03f; Pv[i]=v; if (q.x>xf[nx]-.1f||q.x<xf[0]||q.z<zf[0]||q.z>zf[nz]) { Pt[i].y=-99; continue; } Pt[i]=keep(p,q); } }
static f spinT[TR]; EXPORT(spin) f *spin(int n) { for (int i=0;i<n;i++) spinT[i]=Pt[i].y<-50?0:curl(U,V,W,Pt[i]); return spinT; }
