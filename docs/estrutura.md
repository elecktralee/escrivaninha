# Estrutura e manutenção

A Escrivaninha é uma página estática, sem etapa de build. Edite `index.html`, `assets/css/escrivaninha.css` e `assets/js/escrivaninha.js` diretamente.

Bibliotecas externas carregadas por CDN: PDF.js, JSZip, Tesseract.js, pdf-lib e KaTeX (prévia do editor de fórmulas LaTeX; sem rede, o editor mostra o código legível e copiar/baixar .tex continuam funcionando). A referência por DOI usa Crossref/DataCite. Nenhum arquivo do usuário é enviado para servidor pela página; o processamento de documentos acontece no navegador.

O gerador de tabelas APA/LaTeX (`#tabelas`) monta células clicáveis ou dados colados TSV/CSV, com prévia APA 7 e saída LaTeX booktabs/Markdown; código fica secundário, só para copiar/baixar.

O conversor tem abas PDF → Markdown, DOCX → Markdown e OCR. O DOCX é lido pela estrutura interna (`word/document.xml`, estilos, numeração, relações, notas e mídia) no navegador, com original/info simplificado ao lado, imagens separadas e perdas declaradas. O leitor também aceita PDF: PDF.js extrai texto por página, usa o sumário interno para capítulos simples quando existe, pede senha pelo motor atual e mostra página escaneada como imagem com aviso de OCR; painel, anotações, dicionário e voz são os mesmos dos outros formatos.

O leitor também abre Markdown (renderização própria segura, sem HTML cru executável nem imagem externa), DOCX estruturado, DOC antigo por extração heurística somente leitura sem macro (com erro claro pedindo DOCX quando não é confiável), CSS como código destacado sem aplicar e SVG sanitizado com imagem, texto embutido e código original como texto.

## Formatação: tabelas, fórmulas, figuras e LaTeX

O corpo do texto aceita, além de Markdown simples: `Tabela: título` + linhas `| a | b |` (+ `Nota: …`), `$$ … $$` para equação em bloco (numerada) e `$…$` na frase, e `Figura: legenda` + `![](fig1)` (+ `Fonte: …`). Os botões "Inserir no texto" escrevem essa sintaxe (tabela do gerador, fórmula do editor, imagem enviada, gráfico de barras/linhas/pizza desenhado em canvas a partir de dados colados). A numeração é automática em `fmtDocument()`; o mesmo modelo de blocos alimenta prévia, DOCX (tabela, imagem embutida), PDF, Markdown e LaTeX (`fmtLatexDocument()`, pdfLaTeX; com figuras sai um .zip com `figuras/`).

Referências sem DOI: tipos tese/dissertação, relatório, trabalho em evento, legislação, norma, jornal, vídeo e slides em `formatOtherRef()` (ABNT e APA 7 completos; demais estilos saem marcados como aproximados).

## Leitor e painéis ampliados

O leitor abre ampliado (`#readerWrap.full`, `setReaderFull()`), com Esc/setas e botão de tela cheia do navegador. Painéis de prévia (`makeExpandable()`) ganham o botão "Ampliar". Enquanto há tela ampliada, o `backdrop-filter` do tema vidro é desligado, porque ele prende elementos `position:fixed`.

## Editor de página (Escrever)
- `#edBody` é uma página `contenteditable` com tipografia Computer Modern; o texto é serializado para a sintaxe do corpo (`#fmtBody`, agora dentro de "Texto bruto") a cada edição, e a prévia, o LaTeX, DOCX e PDF saem dali.
- Extras da sintaxe: `{#rótulo}` no fim de legendas e de `$$ … $$`, `{ref:rótulo}` (referência cruzada), `^[texto]` (nota de rodapé) e `[[sumário]]`.
- `fmtDocument({raw:true})` mantém `{ref}`/`^[ ]` para o LaTeX (`\ref`, `\footnote`, `\tableofcontents`); os demais formatos recebem o texto já resolvido (sumário como lista, notas ao final).
- Numeração no editor é só CSS (counters); a numeração oficial vem de `fmtDocument`.

## Páginas por tópico e visual (leva 1 e 2)
- `index.html` (Documentos, Leitura, Texto e referências), `imagens.html` (Imagens) e `audio-video.html` (Áudio e vídeo) dividem a mesma barra `.topic-nav`. `index.html?abrir=<id da ferramenta>` abre uma ferramenta direto (usado pelo link Leitura).
- Visual: `assets/css/paleta.css` é carregado por último em todas as páginas e define tema claro/escuro e 6 paletas por variáveis CSS. `assets/js/paleta.js` (no head) aplica `data-pal` e `data-mode` a partir do localStorage antes de pintar e injeta o seletor na barra. `topicos.css` guarda o hub e os estilos das páginas de tópico.
- Imagens (`assets/js/imagens.js`): recortar, redimensionar, melhorar, fundo (clássico e IA no navegador), girar, exportar, OCR e captura de tela.
- Áudio e vídeo (`assets/js/audiovideo.js`): recorte de áudio em WAV via Web Audio; recorte e redução de vídeo com ffmpeg.wasm (baixado do jsDelivr ao primeiro uso, núcleo ESM, sem multithread); transcrição com transformers.js e modelo Whisper (baixado só ao clicar).
- Leitor: "Modo livro" mostra dois capítulos/páginas lado a lado (`.reader-content.book`), avança de 2 em 2 e mostra "1-2/N". Setas do teclado seguem o modo.
- Ao mexer em cores, usar `--ink`, `--on-ink`, `--solid`, `--glass-line`; nunca `#fff` fixo sobre `--ink`, que vira claro no escuro.
