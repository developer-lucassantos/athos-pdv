import fs from 'fs';
import pngToIco from 'png-to-ico';

pngToIco('build/athos-icon.png')
  .then(buf => {
    fs.writeFileSync('build/icon.ico', buf);
    console.log('Conversion successful. icon.ico generated.');
  })
  .catch(err => {
    console.error('Error generating ICO:', err);
  });
