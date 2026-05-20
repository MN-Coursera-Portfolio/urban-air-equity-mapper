let map;
let geojsonLayer;
let blockData = null;
let demographicData = null;
let chart = null;

// Initialize Map
function initMap() {
    map = L.map('map').setView([40.7, -73.9], 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap'
    }).addTo(map);
}

// Load Data
async function loadData() {
    // Load GeoJSON
    const geoResponse = await fetch('data.json');
    blockData = await geoResponse.json();

    // Load CSV using PapaParse
    Papa.parse('demographics.csv', {
        download: true,
        header: true,
        complete: function(results) {
            demographicData = results.data;
            processAndJoinData();
        }
    });
}

// Join Data
function processAndJoinData() {
    if (!blockData || !demographicData) return;

    blockData.features.forEach(feature => {
        const demo = demographicData.find(d => d.id === feature.id);
        if (demo) {
            feature.properties.total_pop = parseInt(demo.total_pop);
            feature.properties.white_pop = parseInt(demo.white_pop);
            feature.properties.minority_pop = parseInt(demo.minority_pop);
            feature.properties.minority_ratio = feature.properties.minority_pop / feature.properties.total_pop;
        }
    });

    updateVisualization();
}

// Color scale helper
function getColor(d, type) {
    if (type === 'no2') {
        return d > 35 ? '#800026' :
               d > 30 ? '#BD0026' :
               d > 25 ? '#E31A1C' :
               d > 20 ? '#FC4E2A' :
               d > 15 ? '#FD8D3C' :
                        '#FEB24C';
    } else {
        return d > 0.8 ? '#006d2c' :
               d > 0.6 ? '#238b45' :
               d > 0.4 ? '#41ab5d' :
               d > 0.2 ? '#74c476' :
                         '#c7e9c0';
    }
}

// Update Map and Stats
function updateVisualization() {
    const year = document.getElementById('year-select').value;
    const metric = document.getElementById('metric-select').value;
    const no2Key = `no2_${year}`;

    if (geojsonLayer) map.removeLayer(geojsonLayer);

    geojsonLayer = L.geoJson(blockData, {
        style: function(feature) {
            const val = metric === 'no2' ? feature.properties[no2Key] : feature.properties.minority_ratio;
            return {
                fillColor: getColor(val, metric),
                weight: 2,
                opacity: 1,
                color: 'white',
                dashArray: '3',
                fillOpacity: 0.7
            };
        },
        onEachFeature: function(feature, layer) {
            layer.bindPopup(`
                <b>${feature.properties.name}</b><br>
                NO2 (${year}): ${feature.properties[no2Key]} ppb<br>
                Minority Ratio: ${(feature.properties.minority_ratio * 100).toFixed(1)}%
            `);
        }
    }).addTo(map);

    calculateStatistics(year);
}

// Calculate Population-Weighted Exposure
function calculateStatistics(year) {
    const no2Key = `no2_${year}`;
    let totalPop = 0;
    let whitePop = 0;
    let minorityPop = 0;
    
    let totalExposure = 0;
    let whiteExposure = 0;
    let minorityExposure = 0;

    blockData.features.forEach(f => {
        const props = f.properties;
        const no2 = props[no2Key];
        
        totalPop += props.total_pop;
        whitePop += props.white_pop;
        minorityPop += props.minority_pop;

        totalExposure += (no2 * props.total_pop);
        whiteExposure += (no2 * props.white_pop);
        minorityExposure += (no2 * props.minority_pop);
    });

    const avgTotal = totalExposure / totalPop;
    const avgWhite = whiteExposure / whitePop;
    const avgMinority = minorityExposure / minorityPop;

    document.getElementById('stats-output').innerHTML = `
        Average Exposure (Total): <b>${avgTotal.toFixed(2)} ppb</b><br>
        Average Exposure (White): <b>${avgWhite.toFixed(2)} ppb</b><br>
        Average Exposure (Minority): <b>${avgMinority.toFixed(2)} ppb</b><br>
        Disparity Ratio: <b>${(avgMinority / avgWhite).toFixed(2)}x</b>
    `;

    updateChart(avgWhite, avgMinority);
}

// Update Chart.js
function updateChart(white, minority) {
    const ctx = document.getElementById('disparityChart').getContext('2d');
    
    if (chart) chart.destroy();

    chart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['White Population', 'Minority Population'],
            datasets: [{
                label: 'Avg NO2 Exposure (ppb)',
                data: [white, minority],
                backgroundColor: ['#3498db', '#e74c3c']
            }]
        },
        options: {
            responsive: true,
            scales: {
                y: { beginAtZero: true }
            }
        }
    });
}

// Event Listeners
document.getElementById('year-select').onchange = updateVisualization;
document.getElementById('metric-select').onchange = updateVisualization;
document.getElementById('calculate-disparity').onclick = updateVisualization;

// Start init
initMap();
loadData();
