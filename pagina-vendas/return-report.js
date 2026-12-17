import './vendor/jspdf-4.2.1.umd.min.js';

const theme = {
  ink:'#172d4a', muted:'#425775', blue:'#195eaa', line:'#d7e3f1',
  accent:'#eaf3ff', paper:'#f5f8fc', white:'#ffffff', red:'#a32b3b'
};
const page = {width:210, margin:15, bottom:274};
const contentWidth = page.width - page.margin * 2;
const lineFactor = 1.24;

function reportText(value) {
  return String(value ?? '').normalize('NFC')
    .replace(/[\u00a0\u202f]/g,' ').replace(/[\u2010-\u2015]/g,'-')
    .replace(/[\u0000-\u001f\u007f]/g,' ').trim();
}

export function createReturnReport(model) {
  const {jsPDF} = globalThis.jspdf;
  const doc = new jsPDF({orientation:'portrait',unit:'mm',format:'a4',compress:true,putOnlyUsedFonts:true});
  doc.setProperties({title:reportText('Simulação de retorno - ' + model.name),author:'AlphaSignage',subject:'Estimativa de preço por anúncio'});
  let y = 0;

  function setStyle(size,color,bold) {
    doc.setFont('helvetica',bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(color);
  }
  function text(value,x,top,{size = 10,color = theme.ink,bold = false,align = 'left'} = {}) {
    setStyle(size,color,bold);
    doc.text(Array.isArray(value) ? value : reportText(value),x,top,{baseline:'top',align,lineHeightFactor:lineFactor});
  }
  function block(value,maxWidth,size = 10,bold = false) {
    setStyle(size,theme.ink,bold);
    const lines = doc.splitTextToSize(reportText(value),maxWidth);
    return {lines,height:lines.length * size * 25.4 / 72 * lineFactor};
  }
  function rule(x1,x2,top) {
    doc.setDrawColor(theme.line).setLineWidth(0.3).line(x1,top,x2,top);
  }
  function box(x,top,width,height,{fill = theme.white,stroke = theme.line} = {}) {
    doc.setFillColor(fill).setDrawColor(stroke).setLineWidth(0.3).roundedRect(x,top,width,height,2.6,2.6,'FD');
  }
  function masthead(continued) {
    doc.setFillColor(theme.blue).rect(page.margin,15,2,5.5,'F');
    text('AlphaSignage',page.margin + 4,15,{size:12,bold:true});
    text(continued ? 'Simulação de retorno' : 'Página de Vendas',page.width-page.margin,15.8,{size:9,color:theme.muted,align:'right'});
    rule(page.margin,page.width-page.margin,24);
    y = 31;
  }
  function ensureSpace(height) {
    if (y + height <= page.bottom) return;
    doc.addPage();
    masthead(true);
  }

  masthead(false);
  text('Simulação de retorno',page.margin,y,{size:25,bold:true});
  y += 14;
  text('LOCAL DA SIMULAÇÃO',page.margin,y,{size:8.6,color:theme.blue,bold:true});
  text('SALVA EM',page.width-page.margin,y,{size:8.6,color:theme.blue,bold:true,align:'right'});
  const name = block(model.name,contentWidth-51,15,true);
  text(name.lines,page.margin,y+5,{size:15,bold:true});
  text(model.date,page.width-page.margin,y+6,{size:9.3,color:theme.muted,align:'right'});
  y += 7 + Math.max(5,name.height);
  if (model.details) {
    const details = block(model.details,contentWidth,9.3);
    text(details.lines,page.margin,y,{size:9.3,color:theme.muted});
    y += details.height;
  }
  y += 6;

  box(page.margin,y,contentWidth,28,{fill:theme.accent,stroke:'#c9def8'});
  text(model.priceLabel,page.margin+6,y+4.5,{size:10,color:theme.blue,bold:true});
  text(model.price,page.margin+6,y+11.2,{size:25,bold:true});
  text(model.fixed ? 'Por anúncio por mês' : 'Por anúncio',page.width-page.margin-6,y+8,{size:10,color:theme.muted,align:'right'});
  text(model.fixed ? 'Veiculação contínua' : model.duration+' de veiculação',page.width-page.margin-6,y+15.5,{size:12,bold:true,align:'right'});
  y += 33;

  if (model.cost !== null) {
    const gap = 4;
    const width = (contentWidth-gap)/2;
    for (const [index,label,value,color] of [[0,'Custo por anúncio',model.cost,theme.ink],
      [1,'Sobra estimada por anúncio',model.remainder,model.negative ? theme.red : theme.blue]]) {
      const x = page.margin+index*(width+gap);
      box(x,y,width,17,{fill:theme.paper});
      text(label,x+4.5,y+3.1,{size:8.8,color:theme.muted});
      text(value,x+4.5,y+8.1,{size:12.5,bold:true,color});
    }
    y += 22;
  }

  const guidance = block(model.guidance,contentWidth-10,9.3);
  box(page.margin,y,contentWidth,11.5+guidance.height,{fill:theme.paper});
  text('Referência para sua proposta',page.margin+5,y+3.4,{size:10,bold:true});
  text(guidance.lines,page.margin+5,y+8.3,{size:9.3,color:theme.muted});
  y += 17+guidance.height;

  if (model.groups.length) {
    const gap = 4;
    const columnWidth = (contentWidth-2*gap)/3;
    const cards = model.groups.map(group => {
      const rows = group.items.map(([question,answer]) => {
        const label = block(question,columnWidth-8,8.3);
        const value = block(answer,columnWidth-8,9,true);
        return {label,value,height:label.height+value.height+3.3};
      });
      return {title:group.title,rows,height:13+rows.reduce((sum,row)=>sum+row.height,0)};
    });
    for (let start=0;start<cards.length;start+=3) {
      const row = cards.slice(start,start+3);
      const height = Math.max(...row.map(card=>card.height));
      ensureSpace(height+13);
      if (!start) {
        text('Respostas da simulação',page.margin,y,{size:13,bold:true});
        y += 7;
      }
      for (const [column,card] of row.entries()) {
        const left = page.margin+column*(columnWidth+gap);
        box(left,y,columnWidth,height);
        text(card.title,left+4,y+3.8,{size:10,color:theme.blue,bold:true});
        rule(left+4,left+columnWidth-4,y+9.5);
        let top = y+12;
        for (const [index,rowData] of card.rows.entries()) {
          if (index) rule(left+4,left+columnWidth-4,top-1.2);
          text(rowData.label.lines,left+4,top,{size:8.3,color:theme.muted});
          text(rowData.value.lines,left+4,top+rowData.label.height,{size:9,bold:true});
          top += rowData.height;
        }
      }
      y += height+6;
    }
  }
  if (model.method.length) {
    const lines = model.method.map(line=>block(line,contentWidth-7,9.2));
    ensureSpace(10+lines[0].height);
    text('Como a estimativa foi calculada',page.margin,y,{size:12,bold:true});
    y += 6.5;
    for (const line of lines) {
      ensureSpace(line.height+2);
      doc.setFillColor(theme.blue).circle(page.margin+1,y+1.6,0.65,'F');
      text(line.lines,page.margin+4,y,{size:9.2,color:theme.muted});
      y += line.height+2;
    }
  }

  const total = doc.getNumberOfPages();
  for (let number=1;number<=total;number++) {
    doc.setPage(number);
    rule(page.margin,page.width-page.margin,282);
    text('AlphaSignage | Calculadora de retorno',page.margin,285,{size:8,color:theme.muted});
    text(number+' / '+total,page.width-page.margin,285,{size:8,color:theme.muted,align:'right'});
  }
  return doc;
}

export function downloadReturnReport(model) {
  const fileName = model.name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
    .replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'').toLowerCase().slice(0,70);
  createReturnReport(model).save('simulacao-de-retorno'+(fileName?'-'+fileName:'')+'.pdf');
}
