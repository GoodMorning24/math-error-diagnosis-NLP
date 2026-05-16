const fs = require('fs');
const { PDFParse } = require('pdf-parse');

const dataBuffer = fs.readFileSync('/Users/aibokalv/Mycode/zhaokao-exam/test/高二上期中试卷-无答案.pdf');

const parser = new PDFParse({ data: dataBuffer });
parser.getText().then(function(data) {
    console.log('Text length:', data.text.length);
    console.log('First 100 chars:', data.text.substring(0, 100));
}).catch(err => {
    console.error('Error:', err);
});
