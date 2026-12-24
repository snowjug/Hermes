import subprocess, concurrent.futures as cf, json, re
niches={
 "legacy":{"q":["vikram betaal shorts","विक्रम बेताल shorts","akbar birbal shorts","अकबर बीरबल कहानी shorts","tenali raman shorts","तेनाली रामा कहानी shorts",
                "indian soldier story animation shorts","param vir chakra story shorts","कारगिल वीर कहानी shorts","सैनिक की कहानी animation shorts"],
           "t":["vikrambetaal","akbarbirbal","tenaliraman","paramvirchakra"],
           "w":r"betaal|betal|birbal|tenali|soldier|army|chakra|kargil|major|captain|shaheed|fauji|बेताल|बीरबल|तेनाली|सेना|सैनिक|चक्र|शहीद|मेजर|फौज|कारगिल"},
 "toolman":{"q":["free ai tools shorts","free website you should know shorts","open source app shorts","github repo you need shorts",
                 "this free tool is insane shorts","free alternative to paid software shorts","useful websites shorts","best free apps shorts"],
           "t":["aitools","freeaitools","freetools","opensource"],
           "w":r"free|tool|open.?source|github|website|app|\bai\b"},
}
def y(url,n=60):
    p=subprocess.run(["venv/bin/yt-dlp",url,"--flat-playlist","--playlist-end",str(n),"--print","%(view_count)s|%(duration)s|%(id)s|%(title).90s"],capture_output=True,text=True,timeout=240)
    return [l.split("|",3) for l in p.stdout.splitlines() if l.count("|")>=3]
def views(vid):
    p=subprocess.run(["curl","-s","-L","-m","25","-H","Accept-Language: en","https://www.youtube.com/shorts/"+vid],capture_output=True,text=True,errors="ignore")
    m=re.search(r'"viewCount":"(\d+)"',p.stdout); return int(m.group(1)) if m else None
out={}
for n,c in niches.items():
    urls=["ytsearch60:%s"%q for q in c["q"]]+["https://www.youtube.com/hashtag/%s/shorts"%t for t in c["t"]]
    with cf.ThreadPoolExecutor(5) as ex: rows=[r for res in ex.map(y,urls) for r in res]
    found={}
    for v,d,i,t in rows:
        if not re.search(c["w"],t,re.I): continue
        try: d=float(d)
        except: d=0
        if d>180: continue
        try: v=int(float(v))
        except: v=None
        if i not in found or v: found[i]=(v,int(d),t)
    need=[i for i,x in found.items() if x[0] is None][:150]
    with cf.ThreadPoolExecutor(8) as ex:
        for i,v in zip(need,ex.map(views,need)):
            if v: found[i]=(v,found[i][1],found[i][2])
    top=sorted([(x[0],x[1],i,x[2]) for i,x in found.items() if x[0]],reverse=True)[:30]; out[n]=top
    print("===",n,len(found),"relevant shorts; top 15")
    for v,d,i,t in top[:15]: print("%9d | %3ss | %s | %s"%(v,d or "?",i,t[:62]))
json.dump(out,open("top.json","w"),ensure_ascii=False,indent=1)
