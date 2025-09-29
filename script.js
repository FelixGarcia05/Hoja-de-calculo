document.addEventListener('DOMContentLoaded', () => {
    // Event listener to generate the initial workspace
    document.getElementById('generate-matrix-btn').addEventListener('click', generateMatrix);

    // Event listeners for switching between tabs (Simplex, Two-Phase, Big M)
    document.querySelectorAll('.tab-btn').forEach(button => {
        button.addEventListener('click', () => {
            const tab = button.dataset.tab;
            switchTab(tab);
        });
    });

    // Event listeners for the "Solve" buttons on each tab
    document.querySelectorAll('.solve-button').forEach(button => {
        button.addEventListener('click', () => {
            const method = button.dataset.method;
            solve(method);
        });
    });

    // Generate the initial 2x3 matrix and set the first tab as active
    generateMatrix();
    switchTab('simple-simplex');
});

/**
 * Switches the visible tab in the user interface.
 * @param {string} tabId The ID of the tab to make active.
 */
function switchTab(tabId) {
    // Hide all tab content
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
    // Deactivate all tab buttons
    document.querySelectorAll('.tab-btn').forEach(button => button.classList.remove('active'));

    // Show the selected tab's content
    document.getElementById(`${tabId}-content`).classList.add('active');
    // Activate the selected tab button
    document.querySelector(`.tab-btn[data-tab="${tabId}"]`).classList.add('active');
}

/**
 * Generates the input fields for the objective function and constraints based on user input.
 */
function generateMatrix() {
    const numVars = parseInt(document.getElementById('num-vars').value);
    const numConstraints = parseInt(document.getElementById('num-constraints').value);

    const methods = ['ss', '2p', 'bm'];
    methods.forEach(method => {
        const objectiveCoeffsDiv = document.getElementById(`objective-coeffs-${method}`);
        const constraintsGridDiv = document.getElementById(`constraints-grid-${method}`);
        objectiveCoeffsDiv.innerHTML = '';
        constraintsGridDiv.innerHTML = '';

        let zHtml = 'Z = ';
        for (let i = 1; i <= numVars; i++) {
            if (i > 1) {
                zHtml += `<select class="term-op obj-op-${method}"><option value="+">+</option><option value="-">-</option></select>`;
            }
            zHtml += `<div class="coeff-input"><input type="number" class="obj-coeff-${method}" value="0"> X<sub>${i}}</sub></div>`;
        }
        objectiveCoeffsDiv.innerHTML = zHtml;

        for (let i = 1; i <= numConstraints; i++) {
            let rowHtml = `<div class="constraint-row">`;
            for (let j = 1; j <= numVars; j++) {
                if (j > 1) {
                    rowHtml += `<select class="term-op constraint-op-term-${method}"><option value="+">+</option><option value="-">-</option></select>`;
                }
                rowHtml += `<div class="coeff-input"><input type="number" class="constraint-coeff-${method}" value="0"> X<sub>${j}</sub></div>`;
            }
            rowHtml += `<select class="constraint-op-${method}"><option value="<=">&le;</option><option value=">=">&ge;</option><option value="=">=</option></select>`;
            rowHtml += `<input type="number" class="constraint-rhs-${method}" value="0"></div>`;
            constraintsGridDiv.innerHTML += rowHtml;
        }

        if (method === 'ss') {
            const constraintOps = constraintsGridDiv.querySelectorAll(`select.constraint-op-${method}`);
            constraintOps.forEach(select => {
                select.value = '<=';
                Array.from(select.options).forEach(opt => {
                    if (opt.value !== '<=') opt.disabled = true;
                });
            });
        }
    });

    document.getElementById('tabs-container').classList.remove('hidden');
}

/**
 * Main function to start the solving process.
 * @param {string} method The name of the method to use.
 */
function solve(method) {
    const suffix = {'simple-simplex': 'ss', 'two-phase': '2p', 'big-m': 'bm'}[method];
    const outputContainer = document.getElementById(`output-${suffix}`);
    outputContainer.innerHTML = '';

    try {
        const originalObjectiveType = document.querySelector(`input[name="objective-type-${suffix}"]:checked`).value;
        let algorithmicObjectiveType = originalObjectiveType;

        let objectiveCoeffs = [];
        const objInputs = document.querySelectorAll(`.obj-coeff-${suffix}`);
        const objOps = document.querySelectorAll(`.obj-op-${suffix}`);
        objInputs.forEach((input, i) => {
            let value = parseFloat(input.value) || 0;
            if (i > 0 && objOps[i - 1].value === '-') value = -value;
            objectiveCoeffs.push(value);
        });

        // Convert MINIMIZE to MAXIMIZE by multiplying by -1
        if (originalObjectiveType === 'minimize') {
            objectiveCoeffs = objectiveCoeffs.map(c => -c);
            algorithmicObjectiveType = 'maximize';
        }

        const constraintRows = document.querySelectorAll(`#constraints-grid-${suffix} .constraint-row`);
        let constraints = [], constraintTypes = [], rhs = [];
        constraintRows.forEach((row) => {
            const coeffInputs = row.querySelectorAll(`.constraint-coeff-${suffix}`);
            const opTerms = row.querySelectorAll(`.constraint-op-term-${suffix}`);
            let coeffs = [];
            coeffInputs.forEach((input, i) => {
                let value = parseFloat(input.value) || 0;
                if (i > 0 && opTerms[i - 1].value === '-') value = -value;
                coeffs.push(value);
            });
            constraints.push(coeffs);
            constraintTypes.push(row.querySelector(`.constraint-op-${suffix}`).value);
            rhs.push(parseFloat(row.querySelector(`.constraint-rhs-${suffix}`).value) || 0);
        });

        // Normalize RHS to be non-negative
        for (let i = 0; i < constraints.length; i++) {
            if (rhs[i] < 0) {
                rhs[i] *= -1;
                constraints[i] = constraints[i].map(c => -c);
                if (constraintTypes[i] === '<=') constraintTypes[i] = '>=';
                else if (constraintTypes[i] === '>=') constraintTypes[i] = '<=';
            }
        }
        
        const numVars = objectiveCoeffs.length;

        if (method === 'simple-simplex') {
            solveWithSimpleSimplex(outputContainer, numVars, originalObjectiveType, objectiveCoeffs, constraints, constraintTypes, rhs);
        } else if (method === 'two-phase') {
            solveWithTwoPhases(outputContainer, numVars, originalObjectiveType, algorithmicObjectiveType, objectiveCoeffs, constraints, constraintTypes, rhs);
        } else if (method === 'big-m') {
            solveWithBigM(outputContainer, numVars, originalObjectiveType, algorithmicObjectiveType, objectiveCoeffs, constraints, constraintTypes, rhs);
        }

    } catch (error) {
        outputContainer.innerHTML = `<p style="color: #f35a69;"><strong>Error:</strong> ${error.message}</p>`;
        console.error(error);
    }
}


function solveWithSimpleSimplex(outputContainer, numVars, originalObjectiveType, objectiveCoeffs, constraints, constraintTypes, rhs) {
    outputContainer.innerHTML += '<h3>Resolviendo con el Método Simplex Simple</h3>';

    if (constraintTypes.some(op => op !== '<=')) {
        throw new Error("El método Simplex Simple solo funciona con restricciones de tipo '≤'.");
    }
    
    const { tableau, headers, basicVars } = buildInitialTableau(numVars, objectiveCoeffs, constraints, constraintTypes, rhs);
    runSimplex(outputContainer, tableau, headers, basicVars, false, 'maximize');
    displaySolution(outputContainer, numVars, basicVars, tableau, headers, originalObjectiveType);
}

/**
 * Lógica de inicialización de Gran M completamente revisada y corregida.
 */
function solveWithBigM(outputContainer, numVars, originalObjectiveType, algorithmicObjectiveType, objectiveCoeffs, constraints, constraintTypes, rhs) {
    outputContainer.innerHTML += '<h3>Resolviendo con el Método de la Gran M</h3>';
    
    // 1. Construir el tablero inicial
    let { tableau, headers, basicVars, numArtificial } = buildInitialTableau(numVars, objectiveCoeffs, constraints, constraintTypes, rhs);

    if (numArtificial > 0) {
        const M = 10000;
        let zRow = tableau[tableau.length - 1];
        
        // 2. Aplicar la penalización M a la fila Z.
        // El factor de penalización 'M' para el término A_i en la fila Z.
        // Como convertimos todo a MAX (Z'=-Z), si el objetivo original es:
        // - MIN: Max Z' = Max (-Z). Penalización: -M * A_i -> Coeficiente en Z: +M
        // - MAX: Max Z. Penalización: -M * A_i -> Coeficiente en Z: -M
        const M_factor = (originalObjectiveType === 'minimize') ? M : -M;

        // 2a. Añadir el coeficiente M a las columnas de las variables artificiales en la fila Z.
        for (let j = 1; j < zRow.length - 1; j++) {
            const headerName = headers[j];
            if (headerName.startsWith('A')) {
                zRow[j] += M_factor;
            }
        }
        
        // 2b. HACER CANÓNICA la fila Z: El coeficiente de las variables básicas A_i debe ser 0.
        // Para cada fila 'k' donde A_i es básica, hacemos: Z_nuevo = Z_actual - (Coef_A_i_en_Z) * Fila_k
        const artificialVarRowsIndices = [];
        basicVars.forEach(bv => {
            if (bv.name.startsWith('A')) {
                artificialVarRowsIndices.push(bv.row);
            }
        });

        artificialVarRowsIndices.forEach(rowIndex => {
            const artificialRow = tableau[rowIndex];
            const artificialVarName = basicVars.find(bv => bv.row === rowIndex).name;
            const aCol = headers.indexOf(artificialVarName);
            
            if (aCol !== -1) {
                const M_coeff_to_eliminate = zRow[aCol]; 
                for (let j = 1; j < zRow.length; j++) {
                    zRow[j] -= M_coeff_to_eliminate * artificialRow[j];
                }
            }
        });
    }

    // 3. Ejecutar el Simplex estándar con la nueva fila Z penalizada.
    runSimplex(outputContainer, tableau, headers, basicVars, false, algorithmicObjectiveType);

    const rhsCol = headers.length - 1;
    // 4. Comprobar la infactibilidad.
    let hasArtificialInSolution = basicVars.some(bv => {
        if (bv.name.startsWith('A')) {
            const finalValue = tableau[bv.row][rhsCol];
            // Si una variable artificial es básica y su valor es > 0, es infactible.
            return Math.abs(finalValue) > 1e-9;
        }
        return false;
    });

    if (hasArtificialInSolution) {
        outputContainer.innerHTML += '<p style="color: #f35a69;"><strong>Problema infactible:</strong> Una variable artificial permanece en la solución óptima con valor no nulo.</p>';
        return;
    }
    
    // 5. Mostrar la solución final.
    displaySolution(outputContainer, numVars, basicVars, tableau, headers, originalObjectiveType);
}

function solveWithTwoPhases(outputContainer, numVars, originalObjectiveType, algorithmicObjectiveType, objectiveCoeffs, constraints, constraintTypes, rhs) {
    outputContainer.innerHTML += '<h3>Resolviendo con el Método de Dos Fases</h3>';
    
    let { tableau, headers, basicVars, numArtificial } = buildInitialTableau(numVars, objectiveCoeffs, constraints, constraintTypes, rhs);

    if (numArtificial === 0) {
        runSimplex(outputContainer, tableau, headers, basicVars, false, algorithmicObjectiveType);
        displaySolution(outputContainer, numVars, basicVars, tableau, headers, originalObjectiveType);
        return;
    }

    outputContainer.innerHTML += '<h4>Fase 1: Minimizando la suma de variables artificiales</h4>';
    // Phase 1 Tableau: Copiar el tablero original (sin la fila Z original)
    let phase1Tableau = tableau.slice(0, -1).map(row => [...row]);
    
    // Inicializar la nueva fila R (Fila Objetivo de Fase 1)
    let rRow = Array(headers.length).fill(0);
    rRow[0] = 'R';

    // Identificar qué filas tienen variables artificiales básicas
    let artificialVarRowsIndices = [];
    basicVars.forEach(bv => {
        if (bv.name.startsWith('A')) {
            artificialVarRowsIndices.push(bv.row);
        }
    });

    // Construir la fila R (que debe ser canónica para la base actual)
    // R = Suma de A_i. Para llevarlo a la forma de Simplex, la fila R es:
    // R - (Suma de A_i) = 0.
    // Como A_i es básica en la fila 'k', Coef_A_i en R debe ser 0.
    // Operación: R = R - Suma(Fila_k) para cada fila artificial básica.
    artificialVarRowsIndices.forEach(rowIndex => {
        const artRow = phase1Tableau[rowIndex];
        for (let j = 1; j < headers.length; j++) {
            rRow[j] -= artRow[j];
        }
    });
    phase1Tableau.push(rRow);

    // Ejecutar Fase 1 (Maximizar -R)
    runSimplex(outputContainer, phase1Tableau, headers, basicVars, true, 'maximize');

    const rhsCol = headers.length - 1;
    const rValue = phase1Tableau[phase1Tableau.length - 1][rhsCol];

    if (Math.abs(rValue) > 1e-9) {
        outputContainer.innerHTML += '<p style="color: #f35a69;"><strong>Problema infactible:</strong> La Fase 1 resultó en R ≠ 0.</p>';
        return;
    }

    outputContainer.innerHTML += '<h4>Fase 2: Optimizando la función objetivo original</h4>';
    
    // Eliminar columnas de variables artificiales
    let artColsIndices = [];
    headers.forEach((h, i) => { if (h.startsWith('A')) artColsIndices.push(i); });
    
    // Crear el tablero de Fase 2 (filas de restricciones de la fase 1, quitando fila R y columnas A)
    let phase2Tableau = phase1Tableau.slice(0, -1).map(row => row.filter((_, i) => !artColsIndices.includes(i)));
    let phase2Headers = headers.filter((_, i) => !artColsIndices.includes(i));
    
    // Reconstruir la fila Z original (con coeficientes -c_j)
    let zRow = Array(phase2Headers.length).fill(0);
    zRow[0] = 'Z';
    for (let i = 0; i < numVars; i++) {
        const colIdx = phase2Headers.indexOf(`x${i+1}`);
        if (colIdx !== -1) zRow[colIdx] = -objectiveCoeffs[i];
    }
    phase2Tableau.push(zRow);

    // Ajustar la fila Z para que sea canónica (coeficiente 0 para las variables básicas)
    const zRowIdx = phase2Tableau.length - 1;
    // Las variables básicas son las mismas que al final de la Fase 1
    basicVars.forEach((bv) => {
        // Ignorar variables artificiales que puedan quedar en el array, ya que no están en el nuevo tablero
        if (!bv.name.startsWith('A')) {
            const colIdx = phase2Headers.indexOf(bv.name);
            if (colIdx !== -1) { 
                const zCoeff = phase2Tableau[zRowIdx][colIdx];
                if (Math.abs(zCoeff) > 1e-9) {
                    const rowIdx = basicVars.findIndex(b => b.name === bv.name); // Encontrar la fila de restricción
                    if (rowIdx !== -1) {
                        for (let j = 1; j < phase2Headers.length; j++) {
                            phase2Tableau[zRowIdx][j] -= zCoeff * phase2Tableau[rowIdx][j];
                        }
                    }
                }
            }
        }
    });

    // Ejecutar Fase 2
    runSimplex(outputContainer, phase2Tableau, phase2Headers, basicVars.filter(bv => !bv.name.startsWith('A')), false, algorithmicObjectiveType);
    displaySolution(outputContainer, numVars, basicVars, phase2Tableau, phase2Headers, originalObjectiveType);
}

function buildInitialTableau(numVars, objectiveCoeffs, constraints, constraintTypes, rhs) {
    let numSlack = 0, numSurplus = 0, numArtificial = 0;
    constraintTypes.forEach(op => {
        if (op === '<=') numSlack++;
        else if (op === '>=') { numSurplus++; numArtificial++; }
        else if (op === '=') numArtificial++;
    });

    let headers = ['Base', ...Array.from({length: numVars}, (_, i) => `x${i+1}`)];
    if (numSlack > 0) headers.push(...Array.from({length: numSlack}, (_, i) => `s${i+1}`));
    if (numSurplus > 0) headers.push(...Array.from({length: numSurplus}, (_, i) => `e${i+1}`));
    if (numArtificial > 0) headers.push(...Array.from({length: numArtificial}, (_, i) => `A${i+1}`));
    headers.push('RHS');

    let tableau = Array(constraints.length).fill(0).map(() => Array(headers.length).fill(0));
    let basicVars = [];
    let sCount = 1, eCount = 1, aCount = 1;

    // Rellenar las filas de restricciones
    for (let i = 0; i < constraints.length; i++) {
        for (let j = 0; j < numVars; j++) tableau[i][j + 1] = constraints[i][j];
        tableau[i][headers.length - 1] = rhs[i];
        
        if (constraintTypes[i] === '<=') {
            const sCol = headers.indexOf(`s${sCount}`);
            tableau[i][sCol] = 1;
            basicVars.push({ name: `s${sCount++}`, row: i });
        } else if (constraintTypes[i] === '>=') {
            const eCol = headers.indexOf(`e${eCount}`);
            const aCol = headers.indexOf(`A${aCount}`);
            tableau[i][eCol] = -1;
            tableau[i][aCol] = 1;
            basicVars.push({ name: `A${aCount++}`, row: i });
            eCount++;
        } else if (constraintTypes[i] === '=') {
            const aCol = headers.indexOf(`A${aCount}`);
            tableau[i][aCol] = 1;
            basicVars.push({ name: `A${aCount++}`, row: i });
        }
    }

    // Rellenar la fila Z (Objetivo)
    const zRow = Array(headers.length).fill(0);
    zRow[0] = 'Z';
    // Coeficientes -c_j
    for (let i = 0; i < numVars; i++) zRow[i + 1] = -objectiveCoeffs[i]; 
    tableau.push(zRow);

    return { tableau, headers, basicVars, numArtificial };
}

function runSimplex(outputContainer, tableau, headers, basicVars, isPhase1, algorithmicObjectiveType) {
    const isMaximization = (algorithmicObjectiveType === 'maximize' || isPhase1); // Phase 1 is always max (-R)
    
    for (let iteration = 1; iteration <= 30; iteration++) {
        const title = isPhase1 ? `Fase 1 - Iteración ${iteration}` : `Iteración ${iteration}`;
        displayTableau(outputContainer, tableau, headers, title, basicVars);

        const zRow = tableau[tableau.length - 1];
        let pivotCol = -1;
        let selectionCoeff = -1e-9; // Coeficiente más negativo (para maximización)

        // En maximización, buscamos el valor más negativo en la fila Z (ignorando RHS)
        for (let j = 1; j < zRow.length - 1; j++) {
            if (zRow[j] < selectionCoeff) {
                selectionCoeff = zRow[j];
                pivotCol = j;
            }
        }

        if (pivotCol === -1) {
            outputContainer.innerHTML += `<p><strong>Solución óptima encontrada en ${iteration - 1} iteraciones.</strong></p>`;
            return;
        }

        let pivotRow = -1;
        let minRatio = Infinity;
        const rhsCol = tableau[0].length - 1;

        // Criterio de la razón mínima (Mínimo cociente)
        for (let i = 0; i < tableau.length - 1; i++) {
            const pivotCandidate = tableau[i][pivotCol];
            const rhsValue = tableau[i][rhsCol];

            if (pivotCandidate > 1e-9) { // Solo considerar candidatos positivos
                const ratio = rhsValue / pivotCandidate;
                if (ratio >= -1e-9 && ratio < minRatio) { // Solo considerar razones no negativas
                    minRatio = ratio;
                    pivotRow = i;
                }
            }
        }

        if (pivotRow === -1) {
            outputContainer.innerHTML += '<p style="color: #f35a69;"><strong>Problema no acotado:</strong> La solución no está acotada.</p>';
            return;
        }

        highlightPivot(outputContainer, iteration - 1, pivotRow, pivotCol);
        
        // Actualizar la variable básica
        const basicVarToUpdate = basicVars.find(bv => bv.row === pivotRow);
        if (basicVarToUpdate) {
            basicVarToUpdate.name = headers[pivotCol];
        } else {
             // Esto puede ocurrir en la Fase 2 si el array basicVars se filtró incorrectamente.
             // En el contexto de Simplex/Fase 1/Fase 2, basicVars.length === tableau.length - 1
             // Por lo tanto, el índice 'pivotRow' siempre debe ser un índice válido en basicVars.
             // Si llegamos aquí, es un error de lógica grave.
             throw new Error(`Error de lógica: No se encontró la variable básica para la fila ${pivotRow}.`);
        }
        

        // Operaciones de pivoteo
        const pivotElement = tableau[pivotRow][pivotCol];
        
        // Normalizar la fila pivote
        for (let j = 1; j < tableau[pivotRow].length; j++) {
            tableau[pivotRow][j] /= pivotElement;
        }
        
        // Hacer cero los demás elementos de la columna pivote
        for (let i = 0; i < tableau.length; i++) {
            if (i !== pivotRow) {
                const factor = tableau[i][pivotCol];
                for (let j = 1; j < tableau[i].length; j++) {
                    tableau[i][j] -= factor * tableau[pivotRow][j];
                }
            }
        }
    }
    outputContainer.innerHTML += '<p style="color: orange;">Límite de iteraciones alcanzado.</p>';
}

function displayTableau(outputContainer, tableau, headers, title, basicVars) {
    let html = `<h4>${title}</h4><table class="iteration-table"><thead><tr>`;
    headers.forEach(h => html += `<th>${h}</th>`);
    html += '</tr></thead><tbody>';

    tableau.forEach((row, i) => {
        html += '<tr>';
        // Asignar el nombre de la variable básica
        const baseName = (i < basicVars.length) ? basicVars.find(bv => bv.row === i)?.name : row[0];
        html += `<td>${baseName || row[0]}</td>`;

        for (let j = 1; j < row.length; j++) {
            // Formatear números para evitar notación científica y números muy cercanos a cero
            html += `<td>${Math.abs(row[j]) < 1e-9 ? "0.00" : row[j].toFixed(4)}</td>`;
        }
        html += '</tr>';
    });
    
    html += '</tbody></table>';
    outputContainer.innerHTML += html;
}

function highlightPivot(outputContainer, iterIndex, pivotRow, pivotCol) {
    const tables = outputContainer.querySelectorAll('.iteration-table');
    // El índice de la tabla es el número de iteraciones mostradas (iterIndex) + 1 (la tabla que acabamos de mostrar)
    const tableIndex = iterIndex; 
    
    if (tables.length > tableIndex) {
        const table = tables[tableIndex];
        // La fila de datos en la tabla HTML es el índice de la fila pivote + 1 (por la fila de encabezados)
        const row = table.rows[pivotRow + 1]; 
        
        // La celda de datos es el índice de la columna pivote + 1 (por la columna 'Base')
        if (row && row.cells.length > pivotCol + 1) { 
            row.cells[pivotCol + 1].style.backgroundColor = 'var(--primary)';
            row.cells[pivotCol + 1].style.color = 'var(--bg-white)';
            row.cells[pivotCol + 1].style.fontWeight = 'bold';
        }
    }
}

function displaySolution(outputContainer, numVars, basicVars, finalTableau, finalHeaders, originalObjectiveType) {
    const rhsCol = finalHeaders.length - 1;
    let solution = Array(numVars).fill(0);

    // Encontrar el valor de las variables de decisión (x1, x2, ...)
    basicVars.forEach((bv) => {
        if (bv.name.startsWith('x')) {
            const varIndex = parseInt(bv.name.slice(1)) - 1;
            if (varIndex < numVars) {
                // El valor de la variable básica está en la columna RHS de su fila.
                solution[varIndex] = finalTableau[bv.row][rhsCol];
            }
        }
    });
    
    // Calcular el valor final de Z
    let zValue = finalTableau[finalTableau.length - 1][rhsCol];
    
    // Si el problema original era MINIMIZAR, se debe revertir el signo de Z.
    if (originalObjectiveType === 'minimize') {
        zValue *= -1;
    }

    let html = '<div class="solution-box"><h4>Solución Óptima</h4><ul>';
    solution.forEach((val, i) => {
        html += `<li>x<sub>${i+1}</sub> = ${val.toFixed(4)}</li>`;
    });
    html += `<li><strong>Z = ${zValue.toFixed(4)}</strong></li></ul></div>`;
    
    outputContainer.innerHTML += html;
}