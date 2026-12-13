"""Draws Figures 1 and 2 of the red cell negative-result paper from ml-training/external_results/rbc_v020 (300 dpi PNG and vector PDF). Run from the repo root: python3 tools/make-rbc-figures.py"""
import csv, json, math, numpy as np, matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import rcParams
rcParams.update({"font.family":"DejaVu Sans","font.size":11,"axes.spines.top":False,"axes.spines.right":False,"pdf.fonttype":42})
import os; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","docs","figures")+os.sep
D="ml-training/external_results/rbc_v020/"
def load(f):
    rows=list(csv.DictReader(open(D+f)));cols=[c for c in rows[0] if c.startswith("pred_")];cls=[c[5:] for c in cols]
    t=[];p=[]
    for r in rows:
        t.append(r["true"]);p.append(cls[int(np.argmax([float(r[c]) for c in cols]))])
    return t,p,cls
def wilson(k,n,z=1.96):
    if n==0:return (0,0)
    ph=k/n;d=1+z*z/n;c=ph+z*z/(2*n);a=z*math.sqrt(ph*(1-ph)/n+z*z/(4*n*n));return (max(0,(c-a)/d),min(1,(c+a)/d))
data={}
for k,f in(("A","hold_chula_rbc12_predictions_test.csv"),("B","hold_tyas_rbc_predictions_test.csv"),("M","all_predictions_test.csv")):
    t,p,cls=load(f);data[k]=(t,p,cls)
def cnt(k,c):
    t,p,_=data[k];n=sum(1 for x in t if x==c);h=sum(1 for x,y in zip(t,p) if x==c and y==c);return h,n
res={}
for c in("spherocyte","target_cell"):
    for k in"ABM":res[(c,k)]=cnt(k,c)
print(res)
json.dump({f"{c}|{k}":v for (c,k),v in res.items()},open(OUT+"counts.json","w"))
# Figure 1
blue="#1f5fa8";grey="#8a8f98";orange="#d9822b"
fig,ax=plt.subplots(figsize=(8.2,4.6),dpi=300)
labels=["Tyas to Chula\n(trained on Tyas,\ntested on Chula)","Chula to Tyas\n(trained on Chula,\ntested on Tyas)","Mixed sources, same-source\nsplit (leaks; not evidence\nof transfer)"]
order=["A","B","M"];x=np.arange(3);w=0.36
for j,(c,col,name) in enumerate((("spherocyte",blue,"Spherocyte"),("target_cell",orange,"Target cell"))):
    for i,k in enumerate(order):
        h,n=res[(c,k)];lo,hi=wilson(h,n);v=h/n
        ax.bar(x[i]+(j-0.5)*w,v,w*0.92,color=col,alpha=1 if k!="M" else 0.45,hatch="" if k!="M" else "//",edgecolor="white",label=name if i==0 else None)
        ax.errorbar(x[i]+(j-0.5)*w,v,yerr=[[v-lo],[hi-v]],color="black",capsize=3,lw=1)
        ax.text(x[i]+(j-0.5)*w,min(hi+0.03,1.02),(f"{v*100:.2f}%" if 0<v<0.01 else f"{v*100:.1f}%")+f"\n({h}/{n})",ha="center",va="bottom",fontsize=8.5)
ax.axhline(0.60,color="#b3261e",ls="--",lw=1.2);ax.text(0.5,0.615,"pre-registered rule: at least 60%",color="#b3261e",fontsize=9.5,ha="center")
ax.set_xticks(x);ax.set_xticklabels(labels,fontsize=9.5);ax.set_ylim(0,1.18);ax.set_ylabel("Sensitivity (share found)");ax.set_yticks([0,.2,.4,.6,.8,1.0]);ax.set_yticklabels(["0%","20%","40%","60%","80%","100%"])
ax.legend(frameon=False,loc="upper left",bbox_to_anchor=(0.0,1.02),ncol=2)
fig.tight_layout();fig.savefig(OUT+"fig1_sensitivity.png",dpi=300);fig.savefig(OUT+"fig1_sensitivity.pdf");plt.close(fig)
# Figure 2 confusion
fig,axs=plt.subplots(1,2,figsize=(13.2,6.0),dpi=300)
for ax,k,title in zip(axs,("A","B"),("Trained on Tyas, tested on Chula","Trained on Chula, tested on Tyas")):
    t,p,cls=data[k];tc=[c for c in cls if c in set(t)];M=np.zeros((len(tc),len(cls)))
    for a,b in zip(t,p):M[tc.index(a),cls.index(b)]+=1
    N=M/M.sum(1,keepdims=True)
    im=ax.imshow(N,cmap="Blues",vmin=0,vmax=1,aspect="auto")
    ax.set_xticks(range(len(cls)));ax.set_xticklabels([c.replace("_"," ") for c in cls],rotation=50,ha="right",fontsize=9)
    ax.set_yticks(range(len(tc)));ax.set_yticklabels([c.replace("_"," ")+f" (n={int(M[i].sum())})" for i,c in enumerate(tc)],fontsize=9)
    for i in range(len(tc)):
        for j in range(len(cls)):
            if N[i,j]>=0.05:ax.text(j,i,f"{N[i,j]*100:.0f}",ha="center",va="center",fontsize=8,color="white" if N[i,j]>0.5 else "black")
    ax.set_title(title,fontsize=11.5);ax.set_xlabel("Predicted class");ax.set_ylabel("True class")
    for s in ax.spines.values():s.set_visible(False)
fig.tight_layout();fig.savefig(OUT+"fig2_confusion.png",dpi=300);fig.savefig(OUT+"fig2_confusion.pdf");plt.close(fig)
