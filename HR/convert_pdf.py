from markdown_pdf import MarkdownPdf, Section

pdf = MarkdownPdf(toc_level=2)
with open('E:\\HR\\AI_Manager_RnD.md', 'r', encoding='utf-8') as f:
    text = f.read()

pdf.add_section(Section(text))
pdf.save('E:\\HR\\AI_Manager_RnD.pdf')
print("PDF created successfully!")
