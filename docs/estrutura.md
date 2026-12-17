# Estrutura e manutenção

A Escrivaninha é uma página estática, sem etapa de build. Edite `index.html`, `assets/css/escrivaninha.css` e `assets/js/escrivaninha.js` diretamente.

Bibliotecas externas carregadas por CDN: PDF.js, JSZip, Tesseract.js, pdf-lib e KaTeX (prévia do editor de fórmulas LaTeX; sem rede, o editor mostra o código legível e copiar/baixar .tex continuam funcionando). A referência por DOI usa Crossref/DataCite. Nenhum arquivo do usuário é enviado para servidor pela página; o processamento de documentos acontece no navegador.
