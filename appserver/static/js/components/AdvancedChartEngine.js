/**
 * SA-cim_vladiator_Extended - Advanced Chart Engine
 * Version: 2.0.0
 * Author: hire.vladimir@gmail.com
 *
 * Enhanced D3.js visualization engine with advanced chart types,
 * interactive features, and real-time data binding capabilities.
 */

define([
  "jquery",
  "underscore",
  "d3"
], function ($, _, d3) {
  "use strict";

  /**
   * Advanced Chart Engine for sophisticated D3.js visualizations
   */
  class AdvancedChartEngine {
    constructor(options = {}) {
      this.containerSelector = options.container || "#advanced-charts-container";
      this.theme = options.theme || "default";
      this.animationDuration = options.animationDuration || 750;
      this.responsive = options.responsive !== false;
      
      // Chart instances registry
      this.charts = new Map();
      this.dataBindings = new Map();
      
      // Theme configuration
      this.themes = {
        default: {
          primary: "#3498db",
          secondary: "#2ecc71",
          accent: "#e74c3c",
          background: "#ffffff",
          text: "#2c3e50",
          grid: "#ecf0f1"
        },
        dark: {
          primary: "#5dade2",
          secondary: "#58d68d",
          accent: "#ec7063",
          background: "#2c3e50",
          text: "#ecf0f1",
          grid: "#34495e"
        },
        professional: {
          primary: "#1f4e79",
          secondary: "#70ad47",
          accent: "#c5504b",
          background: "#ffffff",
          text: "#404040",
          grid: "#d9d9d9"
        }
      };
      
      this.currentTheme = this.themes[this.theme];
      this.initializeEngine();
    }

    /**
     * Initialize the chart engine
     */
    initializeEngine() {
      // Set up responsive resize handler
      if (this.responsive) {
        $(window).on('resize.advancedCharts', _.debounce(() => {
          this.resizeAllCharts();
        }, 250));
      }
      
      // Initialize theme switching
      this.setupThemeHandling();
      
      console.log("Advanced Chart Engine initialized");
    }

    /**
     * Create an interactive time series chart
     */
    createTimeSeries(containerId, data, options = {}) {
      const config = {
        width: options.width || 800,
        height: options.height || 400,
        margin: { top: 20, right: 50, bottom: 50, left: 70 },
        xField: options.xField || 'timestamp',
        yField: options.yField || 'value',
        title: options.title || 'Time Series Analysis',
        showBrush: options.showBrush !== false,
        showTooltip: options.showTooltip !== false,
        ...options
      };

      const svg = this.createBaseSVG(containerId, config);
      
      // Process time series data
      const processedData = this.processTimeSeriesData(data, config);
      
      // Create scales
      const xScale = d3.scaleTime()
        .domain(d3.extent(processedData, d => d.x))
        .range([0, config.width - config.margin.left - config.margin.right]);
        
      const yScale = d3.scaleLinear()
        .domain(d3.extent(processedData, d => d.y))
        .nice()
        .range([config.height - config.margin.top - config.margin.bottom, 0]);

      // Create line generator
      const line = d3.line()
        .x(d => xScale(d.x))
        .y(d => yScale(d.y))
        .curve(d3.curveMonotoneX);

      // Add axes
      this.addAxis(svg, 'x', xScale, config, 'bottom');
      this.addAxis(svg, 'y', yScale, config, 'left');

      // Add title
      this.addChartTitle(svg, config.title, config);

      // Create chart area
      const chartArea = svg.append('g')
        .attr('class', 'chart-area')
        .attr('transform', `translate(${config.margin.left}, ${config.margin.top})`);

      // Add line path with animation
      const path = chartArea.append('path')
        .datum(processedData)
        .attr('class', 'time-series-line')
        .attr('fill', 'none')
        .attr('stroke', this.currentTheme.primary)
        .attr('stroke-width', 2)
        .attr('d', line);

      // Animate line drawing
      const totalLength = path.node().getTotalLength();
      path
        .attr('stroke-dasharray', totalLength + ' ' + totalLength)
        .attr('stroke-dashoffset', totalLength)
        .transition()
        .duration(this.animationDuration)
        .attr('stroke-dashoffset', 0);

      // Add data points
      this.addDataPoints(chartArea, processedData, xScale, yScale, config);

      // Add brush if enabled
      if (config.showBrush) {
        this.addBrushSelection(chartArea, xScale, yScale, config, processedData);
      }

      // Add tooltip if enabled
      if (config.showTooltip) {
        this.addTooltip(chartArea, processedData, xScale, yScale, config);
      }

      // Register chart for management
      this.registerChart(containerId, 'timeSeries', { svg, config, data: processedData });
      
      return { svg, config, data: processedData };
    }

    /**
     * Create a network diagram for data model relationships
     */
    createNetworkDiagram(containerId, data, options = {}) {
      const config = {
        width: options.width || 900,
        height: options.height || 600,
        margin: { top: 20, right: 20, bottom: 20, left: 20 },
        nodeRadius: options.nodeRadius || 15,
        linkStrength: options.linkStrength || 0.7,
        chargeStrength: options.chargeStrength || -300,
        title: options.title || 'Data Model Relationships',
        ...options
      };

      const svg = this.createBaseSVG(containerId, config);
      
      // Process network data
      const { nodes, links } = this.processNetworkData(data, config);
      
      // Create simulation
      const simulation = d3.forceSimulation(nodes)
        .force('link', d3.forceLink(links).id(d => d.id).strength(config.linkStrength))
        .force('charge', d3.forceManyBody().strength(config.chargeStrength))
        .force('center', d3.forceCenter(config.width / 2, config.height / 2))
        .force('collision', d3.forceCollide().radius(config.nodeRadius + 5));

      // Add title
      this.addChartTitle(svg, config.title, config);

      // Create chart area
      const chartArea = svg.append('g')
        .attr('class', 'network-area')
        .attr('transform', `translate(${config.margin.left}, ${config.margin.top})`);

      // Add links
      const link = chartArea.append('g')
        .attr('class', 'links')
        .selectAll('line')
        .data(links)
        .enter()
        .append('line')
        .attr('stroke', this.currentTheme.grid)
        .attr('stroke-opacity', 0.6)
        .attr('stroke-width', d => Math.sqrt(d.value || 1));

      // Add nodes
      const node = chartArea.append('g')
        .attr('class', 'nodes')
        .selectAll('circle')
        .data(nodes)
        .enter()
        .append('circle')
        .attr('r', config.nodeRadius)
        .attr('fill', d => this.getNodeColor(d.group))
        .attr('stroke', this.currentTheme.background)
        .attr('stroke-width', 2)
        .call(this.createDragBehavior(simulation));

      // Add node labels
      const labels = chartArea.append('g')
        .attr('class', 'labels')
        .selectAll('text')
        .data(nodes)
        .enter()
        .append('text')
        .text(d => d.label || d.id)
        .attr('font-size', '12px')
        .attr('fill', this.currentTheme.text)
        .attr('text-anchor', 'middle')
        .attr('dy', config.nodeRadius + 15);

      // Update positions on simulation tick
      simulation.on('tick', () => {
        link
          .attr('x1', d => d.source.x)
          .attr('y1', d => d.source.y)
          .attr('x2', d => d.target.x)
          .attr('y2', d => d.target.y);

        node
          .attr('cx', d => d.x)
          .attr('cy', d => d.y);

        labels
          .attr('x', d => d.x)
          .attr('y', d => d.y);
      });

      // Add tooltips and interactions
      this.addNetworkTooltips(node, config);
      this.addNetworkInteractions(node, labels, config);

      // Register chart
      this.registerChart(containerId, 'network', { 
        svg, config, simulation, nodes, links 
      });

      return { svg, config, simulation, nodes, links };
    }

    /**
     * Create a treemap visualization for hierarchical data
     */
    createTreemap(containerId, data, options = {}) {
      const config = {
        width: options.width || 800,
        height: options.height || 600,
        margin: { top: 40, right: 20, bottom: 20, left: 20 },
        padding: options.padding || 2,
        title: options.title || 'Hierarchical Data Treemap',
        valueField: options.valueField || 'value',
        nameField: options.nameField || 'name',
        colorScheme: options.colorScheme || 'category20',
        ...options
      };

      const svg = this.createBaseSVG(containerId, config);
      
      // Process hierarchical data
      const root = this.processTreemapData(data, config);
      
      // Create treemap layout
      const treemap = d3.treemap()
        .size([
          config.width - config.margin.left - config.margin.right,
          config.height - config.margin.top - config.margin.bottom
        ])
        .padding(config.padding);

      // Generate tree layout
      treemap(root);

      // Add title
      this.addChartTitle(svg, config.title, config);

      // Create chart area
      const chartArea = svg.append('g')
        .attr('class', 'treemap-area')
        .attr('transform', `translate(${config.margin.left}, ${config.margin.top})`);

      // Color scale
      const colorScale = this.createColorScale(config.colorScheme, root.children?.length || 1);

      // Add rectangles
      const cell = chartArea.selectAll('g.cell')
        .data(root.leaves())
        .enter()
        .append('g')
        .attr('class', 'cell')
        .attr('transform', d => `translate(${d.x0}, ${d.y0})`);

      // Add rectangles with animation
      cell.append('rect')
        .attr('width', 0)
        .attr('height', 0)
        .attr('fill', (d, i) => colorScale(d.parent?.data.name || i))
        .attr('stroke', this.currentTheme.background)
        .attr('stroke-width', 1)
        .transition()
        .duration(this.animationDuration)
        .attr('width', d => d.x1 - d.x0)
        .attr('height', d => d.y1 - d.y0);

      // Add labels
      this.addTreemapLabels(cell, config);

      // Add tooltips and interactions
      this.addTreemapTooltips(cell, config);

      // Register chart
      this.registerChart(containerId, 'treemap', { 
        svg, config, root, treemap 
      });

      return { svg, config, root, treemap };
    }

    /**
     * Create a correlation matrix heatmap
     */
    createCorrelationMatrix(containerId, data, options = {}) {
      const config = {
        width: options.width || 600,
        height: options.height || 600,
        margin: { top: 80, right: 80, bottom: 80, left: 80 },
        cellSize: options.cellSize || 30,
        title: options.title || 'Field Correlation Matrix',
        ...options
      };

      const svg = this.createBaseSVG(containerId, config);
      
      // Process correlation data
      const { matrix, labels } = this.processCorrelationData(data, config);
      
      // Update dimensions based on data
      const matrixSize = labels.length;
      config.width = matrixSize * config.cellSize + config.margin.left + config.margin.right;
      config.height = matrixSize * config.cellSize + config.margin.top + config.margin.bottom;

      // Recreate SVG with correct dimensions
      svg.attr('width', config.width).attr('height', config.height);

      // Create scales
      const xScale = d3.scaleBand()
        .domain(labels)
        .range([0, matrixSize * config.cellSize])
        .padding(0.1);

      const yScale = d3.scaleBand()
        .domain(labels)
        .range([0, matrixSize * config.cellSize])
        .padding(0.1);

      const colorScale = d3.scaleSequential(d3.interpolateRdYlBu)
        .domain([-1, 1]);

      // Add title
      this.addChartTitle(svg, config.title, config);

      // Create chart area
      const chartArea = svg.append('g')
        .attr('class', 'correlation-area')
        .attr('transform', `translate(${config.margin.left}, ${config.margin.top})`);

      // Add cells
      const cells = chartArea.selectAll('rect.correlation-cell')
        .data(matrix.flat())
        .enter()
        .append('rect')
        .attr('class', 'correlation-cell')
        .attr('x', d => xScale(d.x))
        .attr('y', d => yScale(d.y))
        .attr('width', 0)
        .attr('height', 0)
        .attr('fill', d => colorScale(d.value))
        .attr('stroke', this.currentTheme.background)
        .attr('stroke-width', 1);

      // Animate cells
      cells.transition()
        .duration(this.animationDuration)
        .delay((d, i) => i * 10)
        .attr('width', xScale.bandwidth())
        .attr('height', yScale.bandwidth());

      // Add labels
      this.addMatrixLabels(chartArea, labels, xScale, yScale, config);

      // Add correlation values
      this.addCorrelationValues(chartArea, matrix, xScale, yScale, config);

      // Add tooltips
      this.addCorrelationTooltips(cells, config);

      // Register chart
      this.registerChart(containerId, 'correlation', { 
        svg, config, matrix, labels 
      });

      return { svg, config, matrix, labels };
    }

    /**
     * Create compliance radar chart
     */
    createComplianceRadar(containerId, data, options = {}) {
      const config = {
        width: options.width || 500,
        height: options.height || 500,
        margin: { top: 50, right: 50, bottom: 50, left: 50 },
        radius: options.radius || 180,
        levels: options.levels || 5,
        title: options.title || 'CIM Compliance Radar',
        ...options
      };

      const svg = this.createBaseSVG(containerId, config);
      
      // Process radar data
      const radarData = this.processRadarData(data, config);
      
      // Calculate center point
      const centerX = config.width / 2;
      const centerY = config.height / 2;
      const radius = Math.min(centerX - config.margin.left, centerY - config.margin.top);

      // Add title
      this.addChartTitle(svg, config.title, config);

      // Create chart area
      const chartArea = svg.append('g')
        .attr('class', 'radar-area')
        .attr('transform', `translate(${centerX}, ${centerY})`);

      // Create radar grid
      this.createRadarGrid(chartArea, radius, config.levels, radarData.axes);

      // Create radar areas
      this.createRadarAreas(chartArea, radarData, radius, config);

      // Add axis labels
      this.addRadarLabels(chartArea, radarData.axes, radius, config);

      // Register chart
      this.registerChart(containerId, 'radar', { 
        svg, config, data: radarData 
      });

      return { svg, config, data: radarData };
    }

    /**
     * Process time series data
     */
    processTimeSeriesData(data, config) {
      return data.map(d => ({
        x: new Date(d[config.xField]),
        y: +d[config.yField],
        original: d
      }));
    }

    /**
     * Process network data
     */
    processNetworkData(data, config) {
      const nodes = data.nodes || [];
      const links = data.links || [];
      
      return { 
        nodes: nodes.map(n => ({ ...n, id: n.id || n.name })),
        links: links.map(l => ({ ...l }))
      };
    }

    /**
     * Process treemap data
     */
    processTreemapData(data, config) {
      return d3.hierarchy(data)
        .sum(d => d[config.valueField] || 0)
        .sort((a, b) => b.value - a.value);
    }

    /**
     * Process correlation data
     */
    processCorrelationData(data, config) {
      const fields = Object.keys(data[0] || {}).filter(k => typeof data[0][k] === 'number');
      const matrix = [];
      
      fields.forEach((field1, i) => {
        fields.forEach((field2, j) => {
          const correlation = this.calculateCorrelation(data, field1, field2);
          matrix.push({
            x: field1,
            y: field2,
            value: correlation,
            i, j
          });
        });
      });
      
      return { matrix, labels: fields };
    }

    /**
     * Process radar chart data
     */
    processRadarData(data, config) {
      const axes = data.axes || Object.keys(data.values || {});
      const datasets = Array.isArray(data.datasets) ? data.datasets : [data.values];
      
      return {
        axes,
        datasets: datasets.map(dataset => ({
          ...dataset,
          values: axes.map(axis => dataset[axis] || 0)
        }))
      };
    }

    /**
     * Calculate correlation coefficient
     */
    calculateCorrelation(data, field1, field2) {
      const n = data.length;
      if (n === 0) return 0;
      
      const values1 = data.map(d => +d[field1]).filter(v => !isNaN(v));
      const values2 = data.map(d => +d[field2]).filter(v => !isNaN(v));
      
      if (values1.length !== values2.length || values1.length === 0) return 0;
      
      const mean1 = d3.mean(values1);
      const mean2 = d3.mean(values2);
      
      let numerator = 0;
      let denominator1 = 0;
      let denominator2 = 0;
      
      for (let i = 0; i < values1.length; i++) {
        const diff1 = values1[i] - mean1;
        const diff2 = values2[i] - mean2;
        
        numerator += diff1 * diff2;
        denominator1 += diff1 * diff1;
        denominator2 += diff2 * diff2;
      }
      
      const denominator = Math.sqrt(denominator1 * denominator2);
      return denominator === 0 ? 0 : numerator / denominator;
    }

    /**
     * Create base SVG element
     */
    createBaseSVG(containerId, config) {
      // Clear existing content
      d3.select(`#${containerId}`).selectAll("*").remove();
      
      return d3.select(`#${containerId}`)
        .append('svg')
        .attr('width', config.width)
        .attr('height', config.height)
        .attr('class', `advanced-chart ${this.theme}-theme`);
    }

    /**
     * Add chart title
     */
    addChartTitle(svg, title, config) {
      svg.append('text')
        .attr('class', 'chart-title')
        .attr('x', config.width / 2)
        .attr('y', 25)
        .attr('text-anchor', 'middle')
        .attr('font-size', '16px')
        .attr('font-weight', 'bold')
        .attr('fill', this.currentTheme.text)
        .text(title);
    }

    /**
     * Add axis to chart
     */
    addAxis(svg, type, scale, config, orientation) {
      const axis = type === 'x' ? d3.axisBottom(scale) : d3.axisLeft(scale);
      const transform = orientation === 'bottom' 
        ? `translate(${config.margin.left}, ${config.height - config.margin.bottom})`
        : `translate(${config.margin.left}, ${config.margin.top})`;
      
      svg.append('g')
        .attr('class', `${type}-axis`)
        .attr('transform', transform)
        .call(axis)
        .selectAll('text')
        .attr('fill', this.currentTheme.text);
    }

    /**
     * Get node color for network diagrams
     */
    getNodeColor(group) {
      const colors = [
        this.currentTheme.primary,
        this.currentTheme.secondary,
        this.currentTheme.accent,
        '#9b59b6',
        '#f39c12',
        '#1abc9c'
      ];
      return colors[group % colors.length];
    }

    /**
     * Create color scale
     */
    createColorScale(scheme, domain) {
      if (scheme === 'category20') {
        return d3.scaleOrdinal(d3.schemeCategory10);
      }
      return d3.scaleSequential(d3.interpolateViridis)
        .domain([0, domain]);
    }

    /**
     * Register chart for management
     */
    registerChart(containerId, type, chartData) {
      this.charts.set(containerId, {
        type,
        ...chartData,
        created: Date.now()
      });
    }

    /**
     * Resize all charts
     */
    resizeAllCharts() {
      this.charts.forEach((chart, containerId) => {
        const container = document.getElementById(containerId);
        if (container) {
          const newWidth = container.clientWidth;
          const newHeight = container.clientHeight;
          
          if (newWidth !== chart.config.width || newHeight !== chart.config.height) {
            this.resizeChart(containerId, newWidth, newHeight);
          }
        }
      });
    }

    /**
     * Resize specific chart
     */
    resizeChart(containerId, width, height) {
      const chart = this.charts.get(containerId);
      if (!chart) return;
      
      chart.config.width = width;
      chart.config.height = height;
      
      // Recreate chart with new dimensions
      switch (chart.type) {
        case 'timeSeries':
          this.createTimeSeries(containerId, chart.data, chart.config);
          break;
        case 'network':
          this.createNetworkDiagram(containerId, { nodes: chart.nodes, links: chart.links }, chart.config);
          break;
        case 'treemap':
          this.createTreemap(containerId, chart.root.data, chart.config);
          break;
        case 'correlation':
          this.createCorrelationMatrix(containerId, chart.matrix, chart.config);
          break;
        case 'radar':
          this.createComplianceRadar(containerId, chart.data, chart.config);
          break;
      }
    }

    /**
     * Switch theme
     */
    switchTheme(themeName) {
      if (this.themes[themeName]) {
        this.theme = themeName;
        this.currentTheme = this.themes[themeName];
        
        // Update all existing charts
        this.charts.forEach((chart, containerId) => {
          this.resizeChart(containerId, chart.config.width, chart.config.height);
        });
      }
    }

    /**
     * Setup theme handling
     */
    setupThemeHandling() {
      // Add CSS for themes
      const style = document.createElement('style');
      style.textContent = `
        .advanced-chart.default-theme { background: ${this.themes.default.background}; }
        .advanced-chart.dark-theme { background: ${this.themes.dark.background}; }
        .advanced-chart.professional-theme { background: ${this.themes.professional.background}; }
      `;
      document.head.appendChild(style);
    }

    /**
     * Add additional helper methods for specific chart features
     */
    addDataPoints(chartArea, data, xScale, yScale, config) {
      chartArea.selectAll('circle.data-point')
        .data(data)
        .enter()
        .append('circle')
        .attr('class', 'data-point')
        .attr('cx', d => xScale(d.x))
        .attr('cy', d => yScale(d.y))
        .attr('r', 0)
        .attr('fill', this.currentTheme.accent)
        .transition()
        .delay((d, i) => i * 50)
        .duration(this.animationDuration / 2)
        .attr('r', 4);
    }

    addBrushSelection(chartArea, xScale, yScale, config, data) {
      const brush = d3.brushX()
        .extent([[0, 0], [xScale.range()[1], yScale.range()[0]]])
        .on('brush end', (event) => {
          if (event.selection) {
            const [x0, x1] = event.selection.map(xScale.invert);
            console.log('Brush selection:', x0, x1);
            // Trigger brush selection event
            $(document).trigger('chart:brushSelection', { start: x0, end: x1, data });
          }
        });

      chartArea.append('g')
        .attr('class', 'brush')
        .call(brush);
    }

    addTooltip(chartArea, data, xScale, yScale, config) {
      const tooltip = d3.select('body').append('div')
        .attr('class', 'chart-tooltip')
        .style('opacity', 0)
        .style('position', 'absolute')
        .style('background', this.currentTheme.background)
        .style('border', `1px solid ${this.currentTheme.grid}`)
        .style('border-radius', '4px')
        .style('padding', '8px')
        .style('font-size', '12px')
        .style('color', this.currentTheme.text);

      chartArea.selectAll('.data-point')
        .on('mouseover', (event, d) => {
          tooltip.transition().duration(200).style('opacity', 0.9);
          tooltip.html(`
            <strong>${config.title}</strong><br/>
            Time: ${d.x.toLocaleString()}<br/>
            Value: ${d.y.toFixed(2)}
          `)
          .style('left', (event.pageX + 10) + 'px')
          .style('top', (event.pageY - 28) + 'px');
        })
        .on('mouseout', () => {
          tooltip.transition().duration(500).style('opacity', 0);
        });
    }

    /**
     * Clean up resources
     */
    destroy() {
      $(window).off('resize.advancedCharts');
      this.charts.clear();
      this.dataBindings.clear();
      d3.selectAll('.chart-tooltip').remove();
    }
  }

  return AdvancedChartEngine;
});
