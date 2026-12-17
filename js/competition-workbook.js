// Small local XLSX/CSV adapter. No uploaded file is sent to a third-party service.
window.competitionWorkbook=(()=>{
    const esc=value=>String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const column=index=>{let name='';for(index++;index;index=Math.floor((index-1)/26))name=String.fromCharCode(65+(index-1)%26)+name;return name;};
    function download(name,headers,rows){
        const ns='http://schemas.openxmlformats.org',sheet=ns+'/spreadsheetml/2006/main',rel=ns+'/officeDocument/2006/relationships';
        const data=[headers,...rows].map((row,i)=>`<row r="${i+1}">${row.map((v,j)=>`<c r="${column(j)}${i+1}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`).join('')}</row>`).join('');
        const files={
            '[Content_Types].xml':`<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
            '_rels/.rels':`<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
            'xl/workbook.xml':`<workbook xmlns="${sheet}" xmlns:r="${rel}"><sheets><sheet name="Participants" sheetId="1" r:id="rId1"/></sheets></workbook>`,
            'xl/_rels/workbook.xml.rels':`<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
            'xl/worksheets/sheet1.xml':`<worksheet xmlns="${sheet}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><sheetData>${data}</sheetData><autoFilter ref="A1:${column(headers.length-1)}${rows.length+1}"/></worksheet>`
        };
        const bytes=fflate.zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,fflate.strToU8(v)])),{level:0});
        const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
        const a=document.createElement('a');a.href=url;a.download=name+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }
    function csv(text){
        const rows=[];let row=[],cell='',quoted=false;
        for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
            else if(c===','&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell='';}else cell+=c;}
        if(quoted)throw Error('The CSV has an unclosed quoted cell.');row.push(cell);if(row.some(v=>v.trim()))rows.push(row);return rows;
    }
    function xml(bytes){const text=fflate.strFromU8(bytes);if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('Unsupported workbook XML.');const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))throw Error('Invalid workbook XML.');return doc;}
    async function read(file){
        if(!file||file.size>2000000||!file.size)throw Error('Choose an Excel .xlsx or CSV file up to 2 MB.');
        let rows;
        if(/\.csv$/i.test(file.name))rows=csv((await file.text()).replace(/^\ufeff/,''));
        else if(/\.xlsx$/i.test(file.name)){
            let expanded=0;
            const files=fflate.unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
                if(!/^(xl\/sharedStrings\.xml|xl\/worksheets\/sheet1\.xml)$/.test(entry.name))return false;
                expanded+=entry.originalSize;if(expanded>16000000)throw Error('The expanded workbook is too large.');return true;
            }});
            if(!files['xl/worksheets/sheet1.xml'])throw Error('Keep the import data on the first worksheet.');
            const strings=files['xl/sharedStrings.xml']?[...xml(files['xl/sharedStrings.xml']).querySelectorAll('si')].map(n=>[...n.querySelectorAll('t')].map(t=>t.textContent).join('')):[];
            rows=[...xml(files['xl/worksheets/sheet1.xml']).querySelectorAll('sheetData > row')].map(row=>{
                const values=[];for(const cell of row.querySelectorAll('c')){
                    if(cell.querySelector('f'))throw Error('Replace formulas with values before importing.');
                    const label=cell.getAttribute('r').match(/^[A-Z]+/)[0];let index=0;for(const c of label)index=index*26+c.charCodeAt(0)-64;
                    if(index<1||index>32)throw Error('Use at most 32 columns.');
                    const raw=cell.querySelector('v')?.textContent||'';
                    values[index-1]=cell.getAttribute('t')==='s'?strings[Number(raw)]:cell.getAttribute('t')==='inlineStr'?[...cell.querySelectorAll('t')].map(t=>t.textContent).join(''):raw;
                }return values;
            }).filter(r=>r.some(v=>String(v||'').trim()));
        }else throw Error('Use .xlsx or .csv.');
        if(rows.length<2||rows.length>1001)throw Error('Use 1 to 1,000 data rows per file.');
        const headers=rows.shift().map(h=>String(h).trim().toLowerCase());
        if(new Set(headers).size!==headers.length)throw Error('Column headings must be unique.');
        return rows.map(row=>Object.fromEntries(headers.map((key,i)=>[key,String(row[i]??'').trim()])));
    }
    return {download,read};
})();
