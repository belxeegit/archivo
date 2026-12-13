import gzip,re,json,sys
rx=re.compile(r"\((\d+),'en','((?:[^'\\]|\\.)*)'\)")
out={}
with gzip.open(sys.argv[1],'rt',encoding='utf-8',errors='replace') as f:
    for line in f:
        if ",'en','" not in line: continue
        for m in rx.finditer(line):
            out[m.group(1)]=m.group(2).replace("\\'","'").replace('\\"','"').replace('\\\\','\\')
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False)
print(len(out))
