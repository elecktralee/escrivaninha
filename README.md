# Escrivaninha

Caixa de ferramentas de documentos no navegador: conversão de PDF e DOCX para Markdown, OCR, edição e organização de PDF/DOCX, editor visual de fórmulas LaTeX com prévia, gerador visual de tabelas APA/LaTeX (booktabs) e Markdown, formatação acadêmica, referência por DOI e leitor de livros e documentos (PDF por página/capítulo, Markdown seguro, DOCX/DOC, CSS e SVG sanitizado).

## Como abrir

Abra `index.html` em um navegador moderno ou sirva esta pasta com qualquer servidor estático. As ferramentas rodam no navegador; algumas bibliotecas e fontes são carregadas por CDN, e a busca de DOI consulta Crossref/DataCite.

## Estrutura

- `index.html` — marcação da página
- `assets/css/escrivaninha.css` — estilos e temas
- `assets/js/escrivaninha.js` — comportamento e ferramentas
- `assets/img/pixel-scene.svg` — cena pixel art do tema noite neon
- `docs/estrutura.md` — notas de manutenção

## Limites

Livro com DRM não abre dentro da ferramenta. DOCX antigo (.doc) precisa ser salvo como .docx; equações, caixas de texto, comentários e cabeçalho/rodapé do DOCX são declarados como perda na conversão para Markdown. PDF escaneado no leitor aparece como imagem e precisa de OCR para texto/voz. Markdown não executa HTML cru; DOC antigo é heurístico sem macro; CSS não é aplicado; SVG perde script/eventos/links externos na leitura. OCR pode errar, sobretudo em foto de tela. Assinatura é visual, sem certificado ICP-Brasil.
