"""Give every script a version in index.html, so a browser never mixes files from two releases.
Run before each commit that touches src/ or data/: python3 tools/stamp.py"""
import glob,hashlib,json,os,re
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),".."))
F=sorted(glob.glob("src/*.js"));v=hashlib.sha1(b"".join(open(f,"rb").read() for f in F+["src/style.css"]+sorted(glob.glob("data/**/*.bin",recursive=True)))).hexdigest()[:8]
m={"three":"./vendor/three.module.min.js",**{f"./{f}":f"./{f}?v={v}" for f in F if f!="src/main.js"}}
s=open("index.html").read()
s=re.sub(r'<script type="importmap">.*?</script>',lambda _:'<script type="importmap">'+json.dumps({"imports":m},separators=(",",":"))+"</script>",s,flags=re.S)
s=re.sub(r'src="src/main\.js[^"]*"',f'src="src/main.js?v={v}"',s);s=re.sub(r'href="src/style\.css[^"]*"',f'href="src/style.css?v={v}"',s)
open("index.html","w").write(s);print(v)
