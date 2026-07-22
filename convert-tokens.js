const fs = require('fs');
const path = require('path');

/**
 * Normalizes camelCase keys and spaces/special characters into clean kebab-case.
 * Handling camelCase specifically (e.g. fontSize -> font-size).
 * 
 * @param {string} str - The raw token path segment.
 * @returns {string} The kebab-case formatted segment.
 */
function toKebabCase(str) {
  return str
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2') // split camelCase (e.g. fontSize -> font-size)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')           // replace any non-alphanumeric chars with hyphen
    .replace(/^-+|-+$/g, '');              // trim leading/trailing hyphens
}

/**
 * Normalizes an 8-character hex color code (#RRGGBBAA) to either standard hex
 * (#RRGGBB) if alpha is 100%, or standard rgba(r, g, b, a) format.
 * 
 * @param {string} hex - The hex color string.
 * @returns {string} The normalized CSS color value.
 */
function hexToRgba(hex) {
  if (!hex || typeof hex !== 'string') return hex;
  
  const trimmed = hex.trim().replace(/^#/, '');
  
  // 8-character hex (RRGGBBAA)
  if (trimmed.length === 8) {
    const r = parseInt(trimmed.substring(0, 2), 16);
    const g = parseInt(trimmed.substring(2, 4), 16);
    const b = parseInt(trimmed.substring(4, 6), 16);
    const a = parseInt(trimmed.substring(6, 8), 16);
    const alpha = Math.round((a / 255) * 100) / 100;
    
    if (alpha === 1) {
      return `#${trimmed.substring(0, 6)}`;
    }
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  
  // 6-character hex or other formats
  return hex.startsWith('#') ? hex : `#${hex}`;
}

/**
 * Determines the proper CSS custom property variable name for a design token path.
 * Maps top-level groups to standardized CSS prefixes:
 * - primitive colors -> --primitive-color-*
 * - color roles -> --color-*
 * - spacing -> --spacing-*
 * - effect -> --effect-*
 * - typography -> --typography-*
 * 
 * @param {string} pathStr - The dot-notation token path.
 * @returns {string} The formatted CSS variable name.
 */
function getCssVarName(pathStr) {
  const parts = pathStr.split('.').map(p => toKebabCase(p));
  const root = parts[0];
  const rest = parts.slice(1).join('-');
  
  if (root === 'primitive-colors') {
    return `--primitive-color-${rest}`;
  } else if (root === 'color-roles') {
    return `--color-${rest}`;
  } else if (root === 'spacing') {
    return `--spacing-${rest}`;
  } else if (root === 'effect') {
    return `--effect-${rest}`;
  } else if (root === 'typography') {
    return `--typography-${rest}`;
  }
  return `--${parts.join('-')}`;
}

/**
 * Recursively traverses the design tokens tree structure and extracts leaf tokens.
 * A token is defined as any object containing a `type` property.
 * 
 * @param {object} obj - The JSON object subtree to traverse.
 * @param {string[]} pathArr - The accumulated path segments.
 * @returns {object} Flat key-value map of path string -> token object.
 */
function extractTokens(obj, pathArr = []) {
  const tokens = {};
  if (obj && typeof obj === 'object') {
    // If the object has a type property, it represents a token leaf node
    if (obj.type && typeof obj.type === 'string') {
      return { [pathArr.join('.')]: obj };
    }
    
    for (const key of Object.keys(obj)) {
      if (key === 'extensions') continue; // Skip custom Figma extension metadata
      
      const subTokens = extractTokens(obj[key], [...pathArr, key]);
      Object.assign(tokens, subTokens);
    }
  }
  return tokens;
}

/**
 * Searches the design tokens JSON tree by a dot-notation path to find a specific token.
 * 
 * @param {string} pathStr - The dot-notation path to locate.
 * @param {object} tokensRoot - The root tokens object.
 * @returns {object|null} The token object, or null if not found.
 */
function findTokenByPath(pathStr, tokensRoot) {
  const parts = pathStr.split('.');
  let current = tokensRoot;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = current[part];
    } else {
      return null;
    }
  }
  return current;
}

/**
 * Recursively resolves references (e.g. "{primitive colors.group.name}") to
 * find the absolute resolved value of a token.
 * 
 * @param {*} value - The token value string or object.
 * @param {object} tokensRoot - The root design tokens object.
 * @returns {*} The raw primitive value.
 */
function getAbsoluteValue(value, tokensRoot) {
  if (typeof value === 'string') {
    const match = value.match(/^\{([^}]+)\}$/);
    if (match) {
      const refPath = match[1];
      const refToken = findTokenByPath(refPath, tokensRoot);
      if (refToken && refToken.value !== undefined) {
        return getAbsoluteValue(refToken.value, tokensRoot);
      }
    }
  }
  return value;
}

/**
 * Formats Figma's custom shadow type value to standard CSS box-shadow syntax.
 * 
 * @param {object} shadow - The custom-shadow value object.
 * @returns {string} The CSS box-shadow string.
 */
function formatShadow(shadow) {
  const { shadowType, offsetX, offsetY, radius, spread, color } = shadow;
  const normalizedColor = hexToRgba(color);
  const prefix = shadowType === 'innerShadow' ? 'inset ' : '';
  return `${prefix}${offsetX}px ${offsetY}px ${radius}px ${spread}px ${normalizedColor}`;
}

/**
 * Compiles the tokens JSON into a beautiful, standardized, and self-documenting CSS file.
 */
function main() {
  console.log('====================================================');
  console.log('🚀 FIGMA DESIGN TOKENS COMPILER');
  console.log('====================================================');
  
  const inputFileName = 'design-tokens.tokens.json';
  const outputFileName = 'design-tokens.css';
  
  const inputPath = path.join(__dirname, inputFileName);
  const outputPath = path.join(__dirname, outputFileName);
  
  if (!fs.existsSync(inputPath)) {
    console.error(`❌ Error: Source design tokens file not found at: ${inputPath}`);
    process.exit(1);
  }
  
  console.log(`📖 Reading Figma design tokens from: ${inputFileName}...`);
  const rawData = fs.readFileSync(inputPath, 'utf8');
  
  let jsonData;
  try {
    jsonData = JSON.parse(rawData);
  } catch (err) {
    console.error('❌ Error parsing JSON tokens file:', err.message);
    process.exit(1);
  }
  
  // Extract and flatten all tokens from the JSON structure
  const allTokens = extractTokens(jsonData);
  console.log(`✅ Successfully loaded JSON. Extracted ${Object.keys(allTokens).length} leaf tokens.`);
  
  // Group tokens into semantic categories for structured generation
  const primitives = [];
  const roles = [];
  const spacing = [];
  const effects = [];
  const typography = {};
  
  for (const [pathStr, token] of Object.entries(allTokens)) {
    const parts = pathStr.split('.');
    const root = parts[0];
    
    if (root === 'primitive colors') {
      primitives.push({ pathStr, token });
    } else if (root === 'color roles') {
      roles.push({ pathStr, token });
    } else if (root === 'spacing') {
      spacing.push({ pathStr, token });
    } else if (root === 'effect') {
      effects.push({ pathStr, token });
    } else if (root === 'typography') {
      const styleName = parts[1];
      const property = parts[2];
      if (!typography[styleName]) {
        typography[styleName] = {};
      }
      typography[styleName][property] = token;
    }
  }
  
  console.log('\n📊 Token Groups Classified:');
  console.log(`  🔹 Primitive Colors: ${primitives.length}`);
  console.log(`  🔹 Color Roles:      ${roles.length}`);
  console.log(`  🔹 Spacing:          ${spacing.length}`);
  console.log(`  🔹 Effects (Shadow): ${effects.length}`);
  console.log(`  🔹 Typography:       ${Object.keys(typography).length} text styles`);

  // Run validation checks on reference aliases to detect broken pointers
  console.log('\n🔍 Running design token validation checks...');
  let warningCount = 0;
  const validPrimitiveVars = new Set(primitives.map(p => getCssVarName(p.pathStr)));
  
  for (const role of roles) {
    const val = role.token.value;
    if (typeof val === 'string') {
      const match = val.match(/^\{([^}]+)\}$/);
      if (match) {
        const refVarName = getCssVarName(match[1]);
        if (!validPrimitiveVars.has(refVarName)) {
          console.warn(`  ⚠️  Warning: Role '${role.pathStr}' references '${match[1]}' (${refVarName}), which is undefined in primitive colors.`);
          warningCount++;
        }
      }
    }
  }
  
  if (warningCount === 0) {
    console.log('  ✅ Validation passed! All color role aliases successfully map to existing primitives.');
  } else {
    console.log(`  ⚠️  Validation finished with ${warningCount} warning(s). Check missing primitive targets.`);
  }

  console.log(`\n✍️  Compiling design tokens CSS...`);
  const cssLines = [];
  
  // Document Header
  cssLines.push(`/**`);
  cssLines.push(` * FIGMA DESIGN SYSTEM TOKENS`);
  cssLines.push(` * Automatically generated. Do not edit directly.`);
  cssLines.push(` * Generation Date: ${new Date().toLocaleString()}`);
  cssLines.push(` *`);
  cssLines.push(` * 📢 DESIGN SYSTEM ARCHITECTURE INSTRUCTIONS:`);
  cssLines.push(` * =========================================================================`);
  cssLines.push(` * 1. COLOR ROLES (--color-*) represent the semantic UI layer. Always apply`);
  cssLines.push(` *    these variables to elements in your application.`);
  cssLines.push(` *    Example: color: var(--color-on-surface); background: var(--color-surface);`);
  cssLines.push(` *`);
  cssLines.push(` * 2. PRIMITIVE COLORS (--primitive-color-*) represent the raw core palette.`);
  cssLines.push(` *    ❌ DO NOT use primitive variables directly in UI layouts.`);
  cssLines.push(` *    This preserves theme scalability and enables easy palette overrides.`);
  cssLines.push(` * =========================================================================`);
  cssLines.push(` */`);
  cssLines.push(``);
  cssLines.push(`:root {`);
  
  // 1. Primitive Colors
  cssLines.push(`  /* ==========================================================================`);
  cssLines.push(`     PRIMITIVE COLORS (Core palette foundations - DO NOT USE DIRECTLY)`);
  cssLines.push(`     ========================================================================== */`);
  for (const prim of primitives) {
    const varName = getCssVarName(prim.pathStr);
    const value = hexToRgba(prim.token.value);
    cssLines.push(`  ${varName}: ${value};`);
  }
  cssLines.push(``);
  
  // 2. Color Roles (Reference aliases to Primitives)
  cssLines.push(`  /* ==========================================================================`);
  cssLines.push(`     COLOR ROLES (Semantic UI elements - SAFE TO USE DIRECTLY)`);
  cssLines.push(`     ========================================================================== */`);
  for (const role of roles) {
    const varName = getCssVarName(role.pathStr);
    const val = role.token.value;
    let cssVal;
    let comments = '';
    
    if (typeof val === 'string' && val.match(/^\{([^}]+)\}$/)) {
      const match = val.match(/^\{([^}]+)\}$/);
      const refVarName = getCssVarName(match[1]);
      cssVal = `var(${refVarName})`;
      
      const absVal = getAbsoluteValue(val, jsonData);
      if (absVal !== undefined) {
        comments = ` /* Resolved value: ${hexToRgba(absVal)} */`;
      }
    } else {
      cssVal = hexToRgba(val);
    }
    
    cssLines.push(`  ${varName}: ${cssVal};${comments}`);
  }
  cssLines.push(``);
  
  // 3. Spacing Values
  cssLines.push(`  /* ==========================================================================`);
  cssLines.push(`     SPACING TOKENS`);
  cssLines.push(`     ========================================================================== */`);
  for (const sp of spacing) {
    const varName = getCssVarName(sp.pathStr);
    const value = typeof sp.token.value === 'number' ? `${sp.token.value}px` : sp.token.value;
    cssLines.push(`  ${varName}: ${value};`);
  }
  cssLines.push(``);
  
  // 4. Effects (Shadows)
  cssLines.push(`  /* ==========================================================================`);
  cssLines.push(`     EFFECT TOKENS (Box Shadows)`);
  cssLines.push(`     ========================================================================== */`);
  for (const eff of effects) {
    const varName = getCssVarName(eff.pathStr);
    let value;
    if (eff.token.type === 'custom-shadow') {
      value = formatShadow(eff.token.value);
    } else {
      value = eff.token.value;
    }
    cssLines.push(`  ${varName}: ${value};`);
  }
  cssLines.push(``);
  
  // 5. Typography variables
  cssLines.push(`  /* ==========================================================================`);
  cssLines.push(`     TYPOGRAPHY TOKENS`);
  cssLines.push(`     ========================================================================== */`);
  const sortedTypographyStyles = Object.keys(typography).sort();
  for (const styleName of sortedTypographyStyles) {
    const styleKebab = toKebabCase(styleName);
    cssLines.push(`  /* Style Name: ${styleName} */`);
    
    for (const [propName, token] of Object.entries(typography[styleName])) {
      const propKebab = toKebabCase(propName);
      const varName = `--typography-${styleKebab}-${propKebab}`;
      let value = token.value;
      
      if (token.type === 'dimension' && typeof value === 'number') {
        value = `${value}px`;
      }
      if (propName === 'fontFamily' && typeof value === 'string' && !value.startsWith("'") && !value.startsWith('"')) {
        value = `'${value}', sans-serif`;
      }
      
      cssLines.push(`  ${varName}: ${value};`);
    }
  }
  cssLines.push(`}`);
  cssLines.push(``);
  
  // 6. Typography Utility CSS Classes
  cssLines.push(`/* ==========================================================================`);
  cssLines.push(`   TYPOGRAPHY UTILITY CLASSES`);
  cssLines.push(`   ========================================================================== */`);
  
  const propMapping = {
    'fontFamily': 'font-family',
    'fontSize': 'font-size',
    'fontWeight': 'font-weight',
    'fontStyle': 'font-style',
    'fontStretch': 'font-stretch',
    'lineHeight': 'line-height',
    'letterSpacing': 'letter-spacing',
    'textDecoration': 'text-decoration',
    'textCase': 'text-transform',
    'paragraphIndent': 'text-indent',
    'paragraphSpacing': '--paragraph-spacing'
  };
  
  for (const styleName of sortedTypographyStyles) {
    const styleKebab = toKebabCase(styleName);
    cssLines.push(``);
    cssLines.push(`/* Apply typography styling for ${styleName} */`);
    cssLines.push(`.typography-${styleKebab} {`);
    
    for (const propName of Object.keys(typography[styleName])) {
      const cssProp = propMapping[propName];
      if (cssProp) {
        const propKebab = toKebabCase(propName);
        cssLines.push(`  ${cssProp}: var(--typography-${styleKebab}-${propKebab});`);
      }
    }
    cssLines.push(`}`);
  }
  
  fs.writeFileSync(outputPath, cssLines.join('\n'), 'utf8');
  console.log(`\n🎉 Output compiled successfully!`);
  console.log(`📁 Target CSS File: ${outputPath}`);
  console.log('====================================================');
}

main();
