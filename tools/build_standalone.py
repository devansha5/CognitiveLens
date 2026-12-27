"""Build the browser-only HTML version from the same maintained frontend sources."""
from pathlib import Path
import re
ROOT=Path(__file__).resolve().parents[1]
def build(root=ROOT):
    static=root/"static"
    html=(static/"index.html").read_text()
    html=html.replace('<link rel="stylesheet" href="styles.css">',"<style>\n"+(static/"styles.css").read_text()+"\n</style>")
    files=re.findall(r'<script src="([^"]+)" defer></script>',html)
    html=re.sub(r'<script src="[^"]+" defer></script>\n?',"",html)
    js="\n".join((static/n).read_text() for n in files)
    if "</script" in js.lower():raise ValueError("Script contains HTML closing tag")
    html=html.replace("</body>","<script>\n"+js+"\n</script>\n</body>")
    output=root/"CognitiveLens.html";output.write_text(html);return output
if __name__=="__main__":print(build())
