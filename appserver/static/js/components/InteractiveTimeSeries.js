/**
 * SA-cim_vladiator_Extended - Interactive Time Series Component
 * Version: 2.0.0
 * Author: hire.vladimir@gmail.com
 *
 * Advanced time series visualization with interactive features,
 * zoom, pan, brush selection, and multi-series support.
 */

define([
  "jquery",
  "underscore",
  "d3",
  "./AdvancedChartEngine"
], function ($, _, d3, AdvancedChartEngine) {
  "use strict";

  /**
   * Interactive Time Series Visualization Component
   */
  class InteractiveTimeSeries extends AdvancedChartEngine {
    constructor(options = {}) {
      super(options);
      
      this.multiSeries = options.multiSeries || false;
      this.enableZoom = options.enableZoom !== false;
      this.enablePan = options.enablePan !== false;
      this.enableBrush = options.enableBrush !== false;
      this.showCrosshair = options.showCrosshair !== false;
      this.showLegend = options.showLegend !== false;
      this.aggregationLevel = options.aggregationLevel || 'auto';
      
      // Time series specific configurations
      this.timeFormats = {
        second: d3.timeFormat('%H:%M:%S'),
        minute: d3.timeFormat('%H:%M'),
        hour: d3.timeFormat('%m/%d %H:%M'),
        day: d3.timeFormat('%m/%d'),
        week: d3.timeFormat('%m/%d'),
        month: d3.timeFormat('%Y-%m'),
        year: d3.timeFormat('%Y')
      };
      
      this.seriesColors = [
        this.currentTheme.primary,
        this.currentTheme.secondary,
        this.currentTheme.accent,
        '#9b59b6',
        '#f39c12',
        '#1abc9c',
        '#e67e22',
        '#95a5a6'
      ];
      
      this.initializeTimeSeries();
    }

    /**
     * Initialize time series specific features
     */
    initializeTimeSeries() {
      // Set up event handlers
      this.setupEventHandlers();
      
      // Initialize data processing utilities
      this.setupDataProcessing();
      
      console.log("Interactive Time Series component initialized");
    }

    /**
     * Create enhanced time series chart
     */
    createEnhancedTimeSeries(containerId, data, options = {}) {
      const config = {
        width: options.width || 900,
        height: options.height || 500,
        margin: { top: 50, right: 80, bottom: 80, left: 70 },
        focusHeight: options.focusHeight || 80,
        timeField: options.timeField || 'timestamp',
        valueFields: options.valueFields || ['value'],
        title: options.title || 'Interactive Time Series Analysis',
        interpolation: options.interpolation || 'monotoneX',
        showPoints: options.showPoints !== false,
        pointRadius: options.pointRadius || 3,
        lineWidth: options.lineWidth || 2,
        ...options
      };

      // Process the data
      const processedData = this.processTimeSeriesData(data, config);
      const series = this.createSeriesData(processedData, config);

      // Create main chart
      const mainChart = this.createMainTimeSeriesChart(containerId, series, config);
      
      // Create focus chart (mini chart for navigation)
      const focusChart = this.createFocusChart(containerId, series, config, mainChart);
      
      // Add interactive features
      this.addInteractiveFeatures(mainChart, focusChart, series, config);
      
      // Add legend if enabled
      if (this.showLegend && series.length > 1) {
        this.addTimeSeriesLegend(mainChart.svg, series, config);
      }

      // Register chart
      this.registerChart(containerId, 'enhancedTimeSeries', {
        main: mainChart,
        focus: focusChart,
        series,
        config
      });

      return { main: mainChart, focus: focusChart, series, config };
    }

    /**
     * Create main time series chart
     */
    createMainTimeSeriesChart(containerId, series, config) {
      const svg = this.createBaseSVG(containerId + '-main', {
        ...config,
        height: config.height - config.focusHeight - 40
      });

      // Create scales
      const xScale = d3.scaleTime()
        .domain(d3.extent(series[0].data, d => d.x))
        .range([0, config.width - config.margin.left - config.margin.right]);

      const yScale = d3.scaleLinear()
        .domain(this.getYDomain(series))
        .nice()
        .range([config.height - config.margin.top - config.margin.bottom - config.focusHeight - 40, 0]);

      // Create chart area
      const chartArea = svg.append('g')
        .attr('class', 'main-chart-area')
        .attr('transform', `translate(${config.margin.left}, ${config.margin.top})`);

      // Add clipping path
      const clipPath = svg.append('defs')
        .append('clipPath')
        .attr('id', `clip-${containerId}`)
        .append('rect')
        .attr('width', config.width - config.margin.left - config.margin.right)
        .attr('height', config.height - config.margin.top - config.margin.bottom - config.focusHeight - 40);

      // Create line generators
      const lineGenerator = d3.line()
        .x(d => xScale(d.x))
        .y(d => yScale(d.y))
        .curve(this.getCurveType(config.interpolation));

      // Add grid lines
      this.addGridLines(chartArea, xScale, yScale, config);

      // Add axes
      this.addTimeSeriesAxes(svg, xScale, yScale, config);

      // Add title
      this.addChartTitle(svg, config.title, config);

      // Create series groups
      const seriesGroups = chartArea.selectAll('.series-group')
        .data(series)
        .enter()
        .append('g')
        .attr('class', 'series-group')
        .attr('clip-path', `url(#clip-${containerId})`);

      // Add lines
      this.addTimeSeriesLines(seriesGroups, lineGenerator, config);

      // Add points if enabled
      if (config.showPoints) {
        this.addTimeSeriesPoints(seriesGroups, xScale, yScale, config);
      }

      // Add interactive overlays
      this.addInteractiveOverlay(chartArea, xScale, yScale, series, config);

      return {
        svg,
        chartArea,
        xScale,
        yScale,
        lineGenerator,
        config: { ...config, height: config.height - config.focusHeight - 40 }
      };
    }

    /**
     * Create focus chart for navigation
     */
    createFocusChart(containerId, series, config, mainChart) {
      const focusConfig = {
        ...config,
        height: config.focusHeight,
        margin: { top: 10, right: config.margin.right, bottom: 30, left: config.margin.left }
      };

      const svg = this.createBaseSVG(containerId + '-focus', focusConfig);

      // Create scales
      const xScale = d3.scaleTime()
        .domain(d3.extent(series[0].data, d => d.x))
        .range([0, config.width - config.margin.left - config.margin.right]);

      const yScale = d3.scaleLinear()
        .domain(this.getYDomain(series))
        .range([focusConfig.height - focusConfig.margin.top - focusConfig.margin.bottom, 0]);

      // Create chart area
      const chartArea = svg.append('g')
        .attr('class', 'focus-chart-area')
        .attr('transform', `translate(${focusConfig.margin.left}, ${focusConfig.margin.top})`);

      // Create simplified line generator
      const lineGenerator = d3.line()
        .x(d => xScale(d.x))
        .y(d => yScale(d.y))
        .curve(d3.curveMonotoneX);

      // Add simplified series lines
      chartArea.selectAll('.focus-line')
        .data(series)
        .enter()
        .append('path')
        .attr('class', 'focus-line')
        .attr('d', d => lineGenerator(d.data))
        .attr('fill', 'none')
        .attr('stroke', (d, i) => this.seriesColors[i % this.seriesColors.length])
        .attr('stroke-width', 1)
        .attr('opacity', 0.7);

      // Add brush for navigation
      const brush = this.addNavigationBrush(chartArea, xScale, mainChart, config);

      // Add focus axis
      this.addFocusAxis(svg, xScale, focusConfig);

      return {
        svg,
        chartArea,
        xScale,
        yScale,
        brush,
        config: focusConfig
      };
    }

    /**
     * Process time series data
     */
    processTimeSeriesData(data, config) {
      return data.map(d => {
        const processed = {
          x: new Date(d[config.timeField]),
          original: d
        };
        
        // Add value fields
        config.valueFields.forEach(field => {
          processed[field] = +d[field] || 0;
        });
        
        return processed;
      }).sort((a, b) => a.x - b.x);
    }

    /**
     * Create series data structure
     */
    createSeriesData(data, config) {
      return config.valueFields.map((field, index) => ({
        name: field,
        field: field,
        color: this.seriesColors[index % this.seriesColors.length],
        data: data.map(d => ({
          x: d.x,
          y: d[field],
          original: d.original
        })),
        visible: true
      }));
    }

    /**
     * Get Y domain for all series
     */
    getYDomain(series) {
      const allValues = series.reduce((acc, s) => {
        return acc.concat(s.data.map(d => d.y));
      }, []);
      
      return d3.extent(allValues);
    }

    /**
     * Get curve type for interpolation
     */
    getCurveType(interpolation) {
      const curves = {
        linear: d3.curveLinear,
        monotoneX: d3.curveMonotoneX,
        monotoneY: d3.curveMonotoneY,
        cardinal: d3.curveCardinal,
        catmullRom: d3.curveCatmullRom,
        step: d3.curveStep,
        stepBefore: d3.curveStepBefore,
        stepAfter: d3.curveStepAfter
      };
      
      return curves[interpolation] || d3.curveMonotoneX;
    }

    /**
     * Add grid lines
     */
    addGridLines(chartArea, xScale, yScale, config) {
      // Add horizontal grid lines
      chartArea.append('g')
        .attr('class', 'grid horizontal-grid')
        .call(d3.axisLeft(yScale)
          .tickSize(-(config.width - config.margin.left - config.margin.right))
          .tickFormat('')
        )
        .selectAll('line')
        .attr('stroke', this.currentTheme.grid)
        .attr('stroke-opacity', 0.3);

      // Add vertical grid lines
      chartArea.append('g')
        .attr('class', 'grid vertical-grid')
        .attr('transform', `translate(0, ${config.height - config.margin.top - config.margin.bottom - config.focusHeight - 40})`)
        .call(d3.axisBottom(xScale)
          .tickSize(-(config.height - config.margin.top - config.margin.bottom - config.focusHeight - 40))
          .tickFormat('')
        )
        .selectAll('line')
        .attr('stroke', this.currentTheme.grid)
        .attr('stroke-opacity', 0.3);
    }

    /**
     * Add time series axes
     */
    addTimeSeriesAxes(svg, xScale, yScale, config) {
      // X axis
      svg.append('g')
        .attr('class', 'x-axis')
        .attr('transform', `translate(${config.margin.left}, ${config.height - config.margin.bottom - config.focusHeight - 40})`)
        .call(d3.axisBottom(xScale).tickFormat(this.getTimeFormat(xScale.domain())))
        .selectAll('text')
        .attr('fill', this.currentTheme.text);

      // Y axis
      svg.append('g')
        .attr('class', 'y-axis')
        .attr('transform', `translate(${config.margin.left}, ${config.margin.top})`)
        .call(d3.axisLeft(yScale))
        .selectAll('text')
        .attr('fill', this.currentTheme.text);

      // Y axis label
      svg.append('text')
        .attr('class', 'y-axis-label')
        .attr('transform', 'rotate(-90)')
        .attr('y', config.margin.left - 50)
        .attr('x', -(config.height - config.focusHeight - 40) / 2)
        .attr('text-anchor', 'middle')
        .attr('fill', this.currentTheme.text)
        .text(config.yAxisLabel || 'Value');
    }

    /**
     * Add time series lines
     */
    addTimeSeriesLines(seriesGroups, lineGenerator, config) {
      seriesGroups.append('path')
        .attr('class', 'series-line')
        .attr('d', d => lineGenerator(d.data))
        .attr('fill', 'none')
        .attr('stroke', d => d.color)
        .attr('stroke-width', config.lineWidth)
        .attr('stroke-dasharray', function() {
          const totalLength = this.getTotalLength();
          return totalLength + ' ' + totalLength;
        })
        .attr('stroke-dashoffset', function() {
          return this.getTotalLength();
        })
        .transition()
        .duration(this.animationDuration)
        .attr('stroke-dashoffset', 0);
    }

    /**
     * Add time series points
     */
    addTimeSeriesPoints(seriesGroups, xScale, yScale, config) {
      seriesGroups.selectAll('.series-point')
        .data(d => d.data)
        .enter()
        .append('circle')
        .attr('class', 'series-point')
        .attr('cx', d => xScale(d.x))
        .attr('cy', d => yScale(d.y))
        .attr('r', 0)
        .attr('fill', function() {
          return d3.select(this.parentNode).datum().color;
        })
        .transition()
        .delay((d, i) => i * 10)
        .duration(this.animationDuration / 2)
        .attr('r', config.pointRadius);
    }

    /**
     * Add interactive overlay
     */
    addInteractiveOverlay(chartArea, xScale, yScale, series, config) {
      const overlay = chartArea.append('rect')
        .attr('class', 'interactive-overlay')
        .attr('width', config.width - config.margin.left - config.margin.right)
        .attr('height', config.height - config.margin.top - config.margin.bottom - config.focusHeight - 40)
        .attr('fill', 'none')
        .attr('pointer-events', 'all');

      // Add crosshair if enabled
      if (this.showCrosshair) {
        this.addCrosshair(chartArea, overlay, xScale, yScale, series, config);
      }

      // Add tooltip
      this.addTimeSeriesTooltip(overlay, xScale, yScale, series, config);
    }

    /**
     * Add crosshair
     */
    addCrosshair(chartArea, overlay, xScale, yScale, series, config) {
      const crosshair = chartArea.append('g')
        .attr('class', 'crosshair')
        .style('display', 'none');

      const verticalLine = crosshair.append('line')
        .attr('class', 'crosshair-line vertical')
        .attr('y1', 0)
        .attr('y2', config.height - config.margin.top - config.margin.bottom - config.focusHeight - 40)
        .attr('stroke', this.currentTheme.accent)
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', '3,3');

      const horizontalLine = crosshair.append('line')
        .attr('class', 'crosshair-line horizontal')
        .attr('x1', 0)
        .attr('x2', config.width - config.margin.left - config.margin.right)
        .attr('stroke', this.currentTheme.accent)
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', '3,3');

      overlay
        .on('mousemove', (event) => {
          const [mouseX, mouseY] = d3.pointer(event);
          crosshair.style('display', null);
          verticalLine.attr('x1', mouseX).attr('x2', mouseX);
          horizontalLine.attr('y1', mouseY).attr('y2', mouseY);
        })
        .on('mouseout', () => {
          crosshair.style('display', 'none');
        });
    }

    /**
     * Add navigation brush
     */
    addNavigationBrush(chartArea, xScale, mainChart, config) {
      const brush = d3.brushX()
        .extent([[0, 0], [config.width - config.margin.left - config.margin.right, config.focusHeight - 40]])
        .on('brush end', (event) => {
          if (!event.selection) return;
          
          const [x0, x1] = event.selection.map(xScale.invert);
          
          // Update main chart domain
          mainChart.xScale.domain([x0, x1]);
          
          // Update main chart
          this.updateMainChart(mainChart, config);
          
          // Trigger brush event
          $(document).trigger('timeSeries:brushed', { start: x0, end: x1 });
        });

      chartArea.append('g')
        .attr('class', 'brush')
        .call(brush);

      return brush;
    }

    /**
     * Update main chart after brush
     */
    updateMainChart(mainChart, config) {
      const t = d3.transition().duration(300);
      
      // Update axis
      mainChart.svg.select('.x-axis')
        .transition(t)
        .call(d3.axisBottom(mainChart.xScale).tickFormat(this.getTimeFormat(mainChart.xScale.domain())));

      // Update lines
      mainChart.chartArea.selectAll('.series-line')
        .transition(t)
        .attr('d', d => mainChart.lineGenerator(d.data));

      // Update points
      mainChart.chartArea.selectAll('.series-point')
        .transition(t)
        .attr('cx', d => mainChart.xScale(d.x));
    }

    /**
     * Get appropriate time format
     */
    getTimeFormat(domain) {
      const extent = domain[1] - domain[0];
      const second = 1000;
      const minute = second * 60;
      const hour = minute * 60;
      const day = hour * 24;
      const week = day * 7;
      const month = day * 30;
      const year = day * 365;

      if (extent < minute) return this.timeFormats.second;
      if (extent < hour) return this.timeFormats.minute;
      if (extent < day) return this.timeFormats.hour;
      if (extent < week) return this.timeFormats.day;
      if (extent < month) return this.timeFormats.week;
      if (extent < year) return this.timeFormats.month;
      return this.timeFormats.year;
    }

    /**
     * Add time series tooltip
     */
    addTimeSeriesTooltip(overlay, xScale, yScale, series, config) {
      const tooltip = d3.select('body').append('div')
        .attr('class', 'time-series-tooltip')
        .style('opacity', 0)
        .style('position', 'absolute')
        .style('background', this.currentTheme.background)
        .style('border', `1px solid ${this.currentTheme.grid}`)
        .style('border-radius', '4px')
        .style('padding', '10px')
        .style('font-size', '12px')
        .style('color', this.currentTheme.text)
        .style('box-shadow', '0 2px 4px rgba(0,0,0,0.1)');

      overlay.on('mousemove', (event) => {
        const [mouseX] = d3.pointer(event);
        const x0 = xScale.invert(mouseX);
        
        // Find closest data points
        const closestPoints = series.map(s => {
          const bisector = d3.bisector(d => d.x).left;
          const i = bisector(s.data, x0, 1);
          const d0 = s.data[i - 1];
          const d1 = s.data[i];
          return d1 && (x0 - d0.x > d1.x - x0) ? d1 : d0;
        }).filter(d => d);

        if (closestPoints.length > 0) {
          tooltip.transition().duration(200).style('opacity', 0.9);
          
          let tooltipHtml = `<strong>${closestPoints[0].x.toLocaleString()}</strong><br/>`;
          series.forEach((s, i) => {
            if (closestPoints[i]) {
              tooltipHtml += `<span style="color: ${s.color}">●</span> ${s.name}: ${closestPoints[i].y.toFixed(2)}<br/>`;
            }
          });
          
          tooltip.html(tooltipHtml)
            .style('left', (event.pageX + 10) + 'px')
            .style('top', (event.pageY - 28) + 'px');
        }
      })
      .on('mouseout', () => {
        tooltip.transition().duration(500).style('opacity', 0);
      });
    }

    /**
     * Add legend
     */
    addTimeSeriesLegend(svg, series, config) {
      const legend = svg.append('g')
        .attr('class', 'legend')
        .attr('transform', `translate(${config.width - config.margin.right + 10}, ${config.margin.top})`);

      const legendItems = legend.selectAll('.legend-item')
        .data(series)
        .enter()
        .append('g')
        .attr('class', 'legend-item')
        .attr('transform', (d, i) => `translate(0, ${i * 20})`)
        .style('cursor', 'pointer')
        .on('click', (event, d) => {
          this.toggleSeries(d);
        });

      legendItems.append('rect')
        .attr('width', 12)
        .attr('height', 12)
        .attr('fill', d => d.color);

      legendItems.append('text')
        .attr('x', 18)
        .attr('y', 6)
        .attr('dy', '0.35em')
        .attr('fill', this.currentTheme.text)
        .text(d => d.name);
    }

    /**
     * Toggle series visibility
     */
    toggleSeries(series) {
      series.visible = !series.visible;
      
      // Update visual representation
      d3.selectAll('.series-group')
        .filter(d => d.name === series.name)
        .style('opacity', series.visible ? 1 : 0.1);
      
      // Trigger event
      $(document).trigger('timeSeries:seriesToggled', { series });
    }

    /**
     * Setup event handlers
     */
    setupEventHandlers() {
      // Handle zoom events
      $(document).on('timeSeries:zoom', (event, data) => {
        this.handleZoom(data);
      });
      
      // Handle pan events
      $(document).on('timeSeries:pan', (event, data) => {
        this.handlePan(data);
      });
    }

    /**
     * Setup data processing utilities
     */
    setupDataProcessing() {
      // Data aggregation functions
      this.aggregationFunctions = {
        sum: (values) => d3.sum(values),
        mean: (values) => d3.mean(values),
        median: (values) => d3.median(values),
        min: (values) => d3.min(values),
        max: (values) => d3.max(values),
        count: (values) => values.length
      };
    }

    /**
     * Add focus axis
     */
    addFocusAxis(svg, xScale, config) {
      svg.append('g')
        .attr('class', 'focus-x-axis')
        .attr('transform', `translate(${config.margin.left}, ${config.height - config.margin.bottom})`)
        .call(d3.axisBottom(xScale).tickFormat(d3.timeFormat('%m/%d')))
        .selectAll('text')
        .attr('fill', this.currentTheme.text);
    }

    /**
     * Handle zoom functionality
     */
    handleZoom(data) {
      // Implementation for zoom handling
      console.log('Time series zoom:', data);
    }

    /**
     * Handle pan functionality
     */
    handlePan(data) {
      // Implementation for pan handling
      console.log('Time series pan:', data);
    }

    /**
     * Export time series chart
     */
    exportChart(format = 'png') {
      // Implementation for chart export
      console.log('Exporting time series chart as:', format);
    }
  }

  return InteractiveTimeSeries;
});
