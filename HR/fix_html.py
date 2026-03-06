import re

with open('static/js/app.js', 'r', encoding='utf-8') as f:
    text = f.read()

# Fix opening tags with space like < div >
text = re.sub(r'<\s+([a-zA-Z0-9]+)\s*', r'<\1 ', text)
# Fix closing tags like </ div > or </form >
text = re.sub(r'</\s*([a-zA-Z0-9]+)\s*>', r'</\1>', text)
# Fix options like < option value = "..." >
text = re.sub(r'<\s*option\s+value\s*=\s*"([^"]+)"\s*>', r'<option value="\1">', text)
# Fix form tag open
text = re.sub(r'<\s*form\s+onsubmit\s*=\s*"([^"]+)"\s*>', r'<form onsubmit="\1">', text)
# Fix select tag open
text = re.sub(r'<\s*select\s+class="form-control"\s+id="([^"]+)"\s*>', r'<select class="form-control" id="\1">', text)
# Fix api urls like `/ api / team / ${id} `
text = re.sub(r'`\s*/\s*api\s*/\s*([a-zA-Z0-9_]+)\s*/\s*\$\{\s*([a-zA-Z0-9_]+)\s*\}\s*`', r'`/api/\1/${\2}`', text)

with open('static/js/app.js', 'w', encoding='utf-8') as f:
    f.write(text)

print('Fixed HTML tags and API URLs!')
