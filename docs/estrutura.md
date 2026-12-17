# Estrutura e manutenção

A Escrivaninha é uma página estática, sem etapa de build. Edite `index.html`, `assets/css/escrivaninha.css` e `assets/js/escrivaninha.js` diretamente.

Bibliotecas externas carregadas por CDN: PDF.js, JSZip, Tesseract.js, pdf-lib e KaTeX (prévia do editor de fórmulas LaTeX; sem rede, o editor mostra o código legível e copiar/baixar .tex continuam funcionando). A referência por DOI usa Crossref/DataCite. Nenhum arquivo do usuário é enviado para servidor pela página; o processamento de documentos acontece no navegador.

O gerador de tabelas APA/LaTeX (`#tabelas`) monta células clicáveis ou dados colados TSV/CSV, com prévia APA 7 e saída LaTeX booktabs/Markdown; código fica secundário, só para copiar/baixar.

O conversor tem abas PDF → Markdown, DOCX → Markdown e OCR. O DOCX é lido pela estrutura interna (`word/document.xml`, estilos, numeração, relações, notas e mídia) no navegador, com original/info simplificado ao lado, imagens separadas e perdas declaradas. O leitor também aceita PDF: PDF.js extrai texto por página, usa o sumário interno para capítulos simples quando existe, pede senha pelo motor atual e mostra página escaneada como imagem com aviso de OCR; painel, anotações, dicionário e voz são os mesmos dos outros formatos.

O leitor também abre Markdown (renderização própria segura, sem HTML cru executável nem imagem externa), DOCX estruturado, DOC antigo por extração heurística somente leitura sem macro (com erro claro pedindo DOCX quando não é confiável), CSS como código destacado sem aplicar e SVG sanitizado com imagem, texto embutido e código original como texto.
