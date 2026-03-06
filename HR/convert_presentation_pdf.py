from markdown_pdf import MarkdownPdf, Section

pdf = MarkdownPdf(toc_level=2)
with open('E:\\HR\\AI_Manager_Presentation.md', 'r', encoding='utf-8') as f:
    text = f.read()

pdf.add_section(Section(text))
pdf.save('E:\\HR\\AI_Manager_Presentation.pdf')
print("Presentation PDF created successfully!")
