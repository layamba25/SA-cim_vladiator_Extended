/**
 * Visualization Renderer
 * Handles all visualization operations using D3.js and other charting libraries
 */

define(["jquery", "underscore", "d3"], function ($, _, d3) {
  "use strict";

  class VisualizationRenderer {
    constructor() {
      this.charts = new Map();
      this.defaultColors = [
        "#1f77b4",
        "#ff7f0e",
        "#2ca02c",
        "#d62728",
        "#9467bd",
        "#8c564b",
        "#e377c2",
        "#7f7f7f",
        "#bcbd22",
        "#17becf",
      ];
      this.initialized = false;
    }

    /**
     * Initialize the visualization renderer
     */
    initialize() {
      if (this.initialized) return;

      // Set up default D3 configurations
      this.setupD3Defaults();

      // Initialize chart containers
      this.initializeChartContainers();

      this.initialized = true;
      console.log("VisualizationRenderer initialized");
    }

    /**
     * Set up default D3 configurations
     */
    setupD3Defaults() {
      // Set default margins and dimensions
      this.defaultMargins = { top: 20, right: 20, bottom: 30, left: 40 };
      this.defaultWidth = 600;
      this.defaultHeight = 400;
    }

    /**
     * Initialize chart containers
     */
    initializeChartContainers() {
      // Create main visualization container if it doesn't exist
      if ($("#visualization-container").length === 0) {
        $("body").append(
          '<div id="visualization-container" class="visualization-container"></div>'
        );
      }
    }

    /**
     * Render a spider/radar chart for data model relationships
     */
    renderSpiderChart(containerId, data, options = {}) {
      const container = d3.select(`#${containerId}`);
      container.selectAll("*").remove(); // Clear existing content

      const config = {
        width: options.width || this.defaultWidth,
        height: options.height || this.defaultHeight,
        margin: options.margin || this.defaultMargins,
        levels: options.levels || 5,
        maxValue: options.maxValue || 100,
        labelFactor: options.labelFactor || 1.15,
        wrapWidth: options.wrapWidth || 60,
        opacityArea: options.opacityArea || 0.35,
        dotRadius: options.dotRadius || 4,
        opacityCircles: options.opacityCircles || 0.1,
        strokeWidth: options.strokeWidth || 2,
        roundStrokes: options.roundStrokes || false,
        color: d3.scaleOrdinal().range(this.defaultColors),
      };

      const radius = Math.min(config.width / 2, config.height / 2);
      const angleSlice = (Math.PI * 2) / data.axes.length;

      // Create SVG
      const svg = container
        .append("svg")
        .attr("width", config.width + config.margin.left + config.margin.right)
        .attr(
          "height",
          config.height + config.margin.top + config.margin.bottom
        )
        .attr("class", "spider-chart");

      const g = svg
        .append("g")
        .attr(
          "transform",
          `translate(${config.width / 2 + config.margin.left}, ${
            config.height / 2 + config.margin.top
          })`
        );

      // Create the background circles
      const axisGrid = g.append("g").attr("class", "axisWrapper");

      axisGrid
        .selectAll(".levels")
        .data(d3.range(1, config.levels + 1).reverse())
        .enter()
        .append("circle")
        .attr("class", "gridCircle")
        .attr("r", (d) => (radius / config.levels) * d)
        .style("fill", "#CDCDCD")
        .style("stroke", "#CDCDCD")
        .style("fill-opacity", config.opacityCircles)
        .style("filter", "url(#glow)");

      // Add the level labels
      axisGrid
        .selectAll(".axisLabel")
        .data(d3.range(1, config.levels + 1).reverse())
        .enter()
        .append("text")
        .attr("class", "axisLabel")
        .attr("x", 4)
        .attr("y", (d) => (-d * radius) / config.levels)
        .attr("dy", "0.4em")
        .style("font-size", "10px")
        .attr("fill", "#737373")
        .text((d) => ((config.maxValue * d) / config.levels).toFixed(0));

      // Create the straight lines radiating outward from the center
      const axis = axisGrid
        .selectAll(".axis")
        .data(data.axes)
        .enter()
        .append("g")
        .attr("class", "axis");

      axis
        .append("line")
        .attr("x1", 0)
        .attr("y1", 0)
        .attr("x2", (d, i) => radius * Math.cos(angleSlice * i - Math.PI / 2))
        .attr("y2", (d, i) => radius * Math.sin(angleSlice * i - Math.PI / 2))
        .attr("class", "line")
        .style("stroke", "white")
        .style("stroke-width", "2px");

      // Add axis labels
      axis
        .append("text")
        .attr("class", "legend")
        .style("font-size", "11px")
        .attr("text-anchor", "middle")
        .attr("dy", "0.35em")
        .attr(
          "x",
          (d, i) =>
            radius * config.labelFactor * Math.cos(angleSlice * i - Math.PI / 2)
        )
        .attr(
          "y",
          (d, i) =>
            radius * config.labelFactor * Math.sin(angleSlice * i - Math.PI / 2)
        )
        .text((d) => d.axis)
        .call(this.wrap, config.wrapWidth);

      // Draw the radar chart blobs
      const radarLine = d3
        .lineRadial()
        .curve(d3.curveLinearClosed)
        .radius((d) => radius * (d.value / config.maxValue))
        .angle((d, i) => i * angleSlice);

      if (data.data && data.data.length > 0) {
        const blobWrapper = g
          .selectAll(".radarWrapper")
          .data(data.data)
          .enter()
          .append("g")
          .attr("class", "radarWrapper");

        blobWrapper
          .append("path")
          .attr("class", "radarArea")
          .attr("d", (d) => radarLine(d.values))
          .style("fill", (d, i) => config.color(i))
          .style("fill-opacity", config.opacityArea)
          .on("mouseover", function (event, d) {
            // Highlight on hover
            d3.selectAll(".radarArea")
              .transition()
              .duration(200)
              .style("fill-opacity", 0.1);
            d3.select(this)
              .transition()
              .duration(200)
              .style("fill-opacity", 0.7);
          })
          .on("mouseout", function () {
            d3.selectAll(".radarArea")
              .transition()
              .duration(200)
              .style("fill-opacity", config.opacityArea);
          });

        blobWrapper
          .append("path")
          .attr("class", "radarStroke")
          .attr("d", (d) => radarLine(d.values))
          .style("stroke-width", config.strokeWidth + "px")
          .style("stroke", (d, i) => config.color(i))
          .style("fill", "none")
          .style("filter", "url(#glow)");

        // Add dots
        blobWrapper
          .selectAll(".radarCircle")
          .data((d) => d.values)
          .enter()
          .append("circle")
          .attr("class", "radarCircle")
          .attr("r", config.dotRadius)
          .attr(
            "cx",
            (d, i) =>
              radius *
              (d.value / config.maxValue) *
              Math.cos(angleSlice * i - Math.PI / 2)
          )
          .attr(
            "cy",
            (d, i) =>
              radius *
              (d.value / config.maxValue) *
              Math.sin(angleSlice * i - Math.PI / 2)
          )
          .style("fill", (d, i, nodes) =>
            config.color(nodes[0].parentNode.__data__.color)
          )
          .style("fill-opacity", 0.8);
      }

      return svg.node();
    }

    /**
     * Render a bar chart
     */
    renderBarChart(containerId, data, options = {}) {
      const container = d3.select(`#${containerId}`);
      container.selectAll("*").remove();

      const config = {
        width: options.width || this.defaultWidth,
        height: options.height || this.defaultHeight,
        margin: options.margin || this.defaultMargins,
      };

      const width = config.width - config.margin.left - config.margin.right;
      const height = config.height - config.margin.top - config.margin.bottom;

      const svg = container
        .append("svg")
        .attr("width", config.width)
        .attr("height", config.height);

      const g = svg
        .append("g")
        .attr(
          "transform",
          `translate(${config.margin.left},${config.margin.top})`
        );

      const x = d3
        .scaleBand()
        .rangeRound([0, width])
        .padding(0.1)
        .domain(data.map((d) => d.label));

      const y = d3
        .scaleLinear()
        .rangeRound([height, 0])
        .domain([0, d3.max(data, (d) => d.value)]);

      const colorScale = d3.scaleOrdinal(this.defaultColors);

      g.append("g")
        .attr("class", "axis axis--x")
        .attr("transform", `translate(0,${height})`)
        .call(d3.axisBottom(x));

      g.append("g")
        .attr("class", "axis axis--y")
        .call(d3.axisLeft(y).ticks(10));

      g.selectAll(".bar")
        .data(data)
        .enter()
        .append("rect")
        .attr("class", "bar")
        .attr("x", (d) => x(d.label))
        .attr("y", (d) => y(d.value))
        .attr("width", x.bandwidth())
        .attr("height", (d) => height - y(d.value))
        .attr("fill", (d, i) => colorScale(i))
        .on("mouseover", function (event, d) {
          // Add tooltip
          const tooltip = d3
            .select("body")
            .append("div")
            .attr("class", "tooltip")
            .style("opacity", 0);

          tooltip.transition().duration(200).style("opacity", 0.9);
          tooltip
            .html(`${d.label}: ${d.value}`)
            .style("left", event.pageX + "px")
            .style("top", event.pageY - 28 + "px");
        })
        .on("mouseout", function () {
          d3.selectAll(".tooltip").remove();
        });

      return svg.node();
    }

    /**
     * Render a line chart
     */
    renderLineChart(containerId, data, options = {}) {
      const container = d3.select(`#${containerId}`);
      container.selectAll("*").remove();

      const config = {
        width: options.width || this.defaultWidth,
        height: options.height || this.defaultHeight,
        margin: options.margin || this.defaultMargins,
      };

      const width = config.width - config.margin.left - config.margin.right;
      const height = config.height - config.margin.top - config.margin.bottom;

      const parseTime = d3.timeParse("%Y-%m-%d %H:%M:%S");

      const svg = container
        .append("svg")
        .attr("width", config.width)
        .attr("height", config.height);

      const g = svg
        .append("g")
        .attr(
          "transform",
          `translate(${config.margin.left},${config.margin.top})`
        );

      const x = d3
        .scaleTime()
        .rangeRound([0, width])
        .domain(d3.extent(data, (d) => parseTime(d.time)));

      const y = d3
        .scaleLinear()
        .rangeRound([height, 0])
        .domain(d3.extent(data, (d) => d.value));

      const line = d3
        .line()
        .x((d) => x(parseTime(d.time)))
        .y((d) => y(d.value));

      g.append("g")
        .attr("transform", `translate(0,${height})`)
        .call(d3.axisBottom(x));

      g.append("g").call(d3.axisLeft(y));

      g.append("path")
        .datum(data)
        .attr("fill", "none")
        .attr("stroke", this.defaultColors[0])
        .attr("stroke-linejoin", "round")
        .attr("stroke-linecap", "round")
        .attr("stroke-width", 1.5)
        .attr("d", line);

      return svg.node();
    }

    /**
     * Render a pie chart
     */
    renderPieChart(containerId, data, options = {}) {
      const container = d3.select(`#${containerId}`);
      container.selectAll("*").remove();

      const config = {
        width: options.width || this.defaultWidth,
        height: options.height || this.defaultHeight,
        radius:
          options.radius ||
          Math.min(this.defaultWidth, this.defaultHeight) / 2 - 10,
      };

      const svg = container
        .append("svg")
        .attr("width", config.width)
        .attr("height", config.height);

      const g = svg
        .append("g")
        .attr(
          "transform",
          `translate(${config.width / 2},${config.height / 2})`
        );

      const color = d3.scaleOrdinal(this.defaultColors);

      const pie = d3
        .pie()
        .sort(null)
        .value((d) => d.value);

      const path = d3
        .arc()
        .outerRadius(config.radius - 10)
        .innerRadius(0);

      const label = d3
        .arc()
        .outerRadius(config.radius - 40)
        .innerRadius(config.radius - 40);

      const arc = g
        .selectAll(".arc")
        .data(pie(data))
        .enter()
        .append("g")
        .attr("class", "arc");

      arc
        .append("path")
        .attr("d", path)
        .attr("fill", (d) => color(d.data.label));

      arc
        .append("text")
        .attr("transform", (d) => `translate(${label.centroid(d)})`)
        .attr("dy", "0.35em")
        .text((d) => d.data.label);

      return svg.node();
    }

    /**
     * Render a heatmap
     */
    renderHeatmap(containerId, data, options = {}) {
      const container = d3.select(`#${containerId}`);
      container.selectAll("*").remove();

      const config = {
        width: options.width || this.defaultWidth,
        height: options.height || this.defaultHeight,
        margin: options.margin || this.defaultMargins,
      };

      const width = config.width - config.margin.left - config.margin.right;
      const height = config.height - config.margin.top - config.margin.bottom;

      const svg = container
        .append("svg")
        .attr("width", config.width)
        .attr("height", config.height);

      const g = svg
        .append("g")
        .attr(
          "transform",
          `translate(${config.margin.left},${config.margin.top})`
        );

      // Extract unique x and y values
      const xValues = [...new Set(data.map((d) => d.x))];
      const yValues = [...new Set(data.map((d) => d.y))];

      const x = d3.scaleBand().range([0, width]).domain(xValues).padding(0.01);

      const y = d3.scaleBand().range([height, 0]).domain(yValues).padding(0.01);

      const colorScale = d3
        .scaleSequential()
        .interpolator(d3.interpolateBlues)
        .domain(d3.extent(data, (d) => d.value));

      g.selectAll()
        .data(data)
        .enter()
        .append("rect")
        .attr("x", (d) => x(d.x))
        .attr("y", (d) => y(d.y))
        .attr("width", x.bandwidth())
        .attr("height", y.bandwidth())
        .style("fill", (d) => colorScale(d.value));

      // Add axes
      g.append("g")
        .attr("transform", `translate(0,${height})`)
        .call(d3.axisBottom(x));

      g.append("g").call(d3.axisLeft(y));

      return svg.node();
    }

    /**
     * Create a data model relationship visualization
     */
    renderDataModelRelationships(containerId, models, options = {}) {
      const container = d3.select(`#${containerId}`);
      container.selectAll("*").remove();

      const config = {
        width: options.width || 800,
        height: options.height || 600,
        nodeRadius: options.nodeRadius || 20,
        linkDistance: options.linkDistance || 100,
        charge: options.charge || -300,
      };

      const svg = container
        .append("svg")
        .attr("width", config.width)
        .attr("height", config.height);

      const simulation = d3
        .forceSimulation()
        .force(
          "link",
          d3
            .forceLink()
            .id((d) => d.id)
            .distance(config.linkDistance)
        )
        .force("charge", d3.forceManyBody().strength(config.charge))
        .force("center", d3.forceCenter(config.width / 2, config.height / 2));

      const link = svg
        .append("g")
        .attr("class", "links")
        .selectAll("line")
        .data(models.links)
        .enter()
        .append("line")
        .attr("stroke-width", (d) => Math.sqrt(d.value));

      const node = svg
        .append("g")
        .attr("class", "nodes")
        .selectAll("circle")
        .data(models.nodes)
        .enter()
        .append("circle")
        .attr("r", config.nodeRadius)
        .attr(
          "fill",
          (d, i) => this.defaultColors[i % this.defaultColors.length]
        )
        .call(
          d3
            .drag()
            .on("start", this.dragstarted)
            .on("drag", this.dragged)
            .on("end", this.dragended)
        );

      node.append("title").text((d) => d.id);

      simulation.nodes(models.nodes).on("tick", ticked);

      simulation.force("link").links(models.links);

      function ticked() {
        link
          .attr("x1", (d) => d.source.x)
          .attr("y1", (d) => d.source.y)
          .attr("x2", (d) => d.target.x)
          .attr("y2", (d) => d.target.y);

        node.attr("cx", (d) => d.x).attr("cy", (d) => d.y);
      }

      return svg.node();
    }

    /**
     * Helper function for wrapping long text
     */
    wrap(text, width) {
      text.each(function () {
        const text = d3.select(this);
        const words = text.text().split(/\s+/).reverse();
        let word;
        let line = [];
        let lineNumber = 0;
        const lineHeight = 1.4;
        const y = text.attr("y");
        const x = text.attr("x");
        const dy = parseFloat(text.attr("dy"));
        let tspan = text
          .text(null)
          .append("tspan")
          .attr("x", x)
          .attr("y", y)
          .attr("dy", dy + "em");

        while ((word = words.pop())) {
          line.push(word);
          tspan.text(line.join(" "));
          if (tspan.node().getComputedTextLength() > width) {
            line.pop();
            tspan.text(line.join(" "));
            line = [word];
            tspan = text
              .append("tspan")
              .attr("x", x)
              .attr("y", y)
              .attr("dy", ++lineNumber * lineHeight + dy + "em")
              .text(word);
          }
        }
      });
    }

    /**
     * Drag event handlers for force simulation
     */
    dragstarted(event, d) {
      if (!event.active) simulation.alphaTarget(0.3).restart();
      d.fx = d.x;
      d.fy = d.y;
    }

    dragged(event, d) {
      d.fx = event.x;
      d.fy = event.y;
    }

    dragended(event, d) {
      if (!event.active) simulation.alphaTarget(0);
      d.fx = null;
      d.fy = null;
    }

    /**
     * Clear all visualizations
     */
    clearAllVisualizations() {
      d3.selectAll("#visualization-container svg").remove();
      this.charts.clear();
    }

    /**
     * Export visualization as SVG
     */
    exportAsSVG(containerId, filename = "visualization.svg") {
      const svg = d3.select(`#${containerId} svg`);
      if (svg.empty()) {
        throw new Error("No SVG found in container");
      }

      const svgData = new XMLSerializer().serializeToString(svg.node());
      const blob = new Blob([svgData], { type: "image/svg+xml" });
      const url = window.URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();

      window.URL.revokeObjectURL(url);
    }
  }

  return VisualizationRenderer;
});
