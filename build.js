// build.js - Local compilation script to bundle HTML/CSS/JS and Views
const fs = require('fs');
const path = require('path');

function runBuild() {
  const srcDir = path.join(__dirname, 'src');
  const destFile = path.join(__dirname, 'index.html');

  if (!fs.existsSync(srcDir)) {
    console.error('Source directory src/ not found.');
    process.exit(1);
  }

  try {
    // 1. Read index.html template
    let html = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');

    // 2. Inline CSS
    const css = fs.readFileSync(path.join(srcDir, 'styles.css'), 'utf8');
    html = html.replace('/* INLINE_CSS */', () => css);

    // 3. Inline JS
    const js = fs.readFileSync(path.join(srcDir, 'app.js'), 'utf8');
    html = html.replace('// INLINE_JS', () => js);

    // 4. Inline all Views as HTML templates
    const viewsDir = path.join(srcDir, 'views');
    const viewFiles = fs.readdirSync(viewsDir);
    let viewsHTML = '';

    viewFiles.forEach(file => {
      if (file.endsWith('.html')) {
        const viewName = path.basename(file, '.html');
        const content = fs.readFileSync(path.join(viewsDir, file), 'utf8');
        viewsHTML += `<template id="temp-${viewName}">\n${content}\n</template>\n\n`;
      }
    });

    html = html.replace('<!-- INLINE_VIEWS -->', () => viewsHTML);

    fs.writeFileSync(destFile, html, 'utf8');
    console.log('Successfully bundled project into index.html at root.');
  } catch (err) {
    console.error('Build failed: ', err);
    process.exit(1);
  }
}

runBuild();
