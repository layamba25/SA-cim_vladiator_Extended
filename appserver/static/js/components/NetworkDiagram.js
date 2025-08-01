/**
 * SA-cim_vladiator_Extended - Network Diagram Component
 * Version: 2.0.0
 * Author: hire.vladimir@gmail.com
 *
 * Interactive network diagram for visualizing data model relationships,
 * field dependencies, and CIM compliance connections.
 */

define([
  "jquery",
  "underscore",
  "d3",
  "./AdvancedChartEngine"
], function ($, _, d3, AdvancedChartEngine) {
  "use strict";

  /**
   * Network Diagram Visualization Component
   */
  class NetworkDiagram extends AdvancedChartEngine {
    constructor(options = {}) {
      super(options);
      
      this.layoutType = options.layoutType || 'force';
      this.nodeSize = options.nodeSize || 'fixed';
      this.linkType = options.linkType || 'straight';
      this.enableClustering = options.enableClustering !== false;
      this.showLabels = options.showLabels !== false;
      this.enableFiltering = options.enableFiltering !== false;
      
      // Network specific configurations
      this.forceStrength = {
        link: options.linkStrength || 0.7,
        charge: options.chargeStrength || -300,
        collision: options.collisionStrength || 1,
        center: options.centerStrength || 0.1
      };
      
      this.nodeTypes = {
        datamodel: { color: this.currentTheme.primary, radius: 20, shape: 'circle' },
        field: { color: this.currentTheme.secondary, radius: 12, shape: 'circle' },
        validation: { color: this.currentTheme.accent, radius: 8, shape: 'square' },
        compliance: { color: '#9b59b6', radius: 15, shape: 'diamond' },
        category: { color: '#f39c12', radius: 18, shape: 'triangle' }
      };
      
      this.linkTypes = {
        contains: { color: this.currentTheme.grid, width: 2, dash: 'none' },
        validates: { color: this.currentTheme.accent, width: 1.5, dash: '5,5' },
        relates: { color: this.currentTheme.secondary, width: 1, dash: 'none' },
        depends: { color: '#e67e22', width: 2, dash: '3,3' }
      };
      
      this.initializeNetworkDiagram();
    }

    /**
     * Initialize network diagram specific features
     */
    initializeNetworkDiagram() {
      this.setupForceSimulation();
      this.setupNodeShapes();
      this.setupFilteringControls();
      
      console.log("Network Diagram component initialized");
    }

    /**
     * Create enhanced network diagram
     */
    createEnhancedNetworkDiagram(containerId, data, options = {}) {
      const config = {
        width: options.width || 1000,
        height: options.height || 700,
        margin: { top: 60, right: 120, bottom: 60, left: 60 },
        title: options.title || 'Data Model Relationship Network',
        showMinimap: options.showMinimap !== false,
        enableZoom: options.enableZoom !== false,
        enableDrag: options.enableDrag !== false,
        ...options
      };

      // Process network data
      const { nodes, links } = this.processNetworkData(data, config);
      
      // Create main SVG
      const svg = this.createBaseSVG(containerId, config);
      
      // Add title
      this.addChartTitle(svg, config.title, config);
      
      // Create main chart area with zoom
      const { chartArea, zoomBehavior } = this.createZoomableArea(svg, config);
      
      // Create force simulation
      const simulation = this.createForceSimulation(nodes, links, config);
      
      // Create network elements
      const networkElements = this.createNetworkElements(chartArea, nodes, links, config);
      
      // Add interactive features
      this.addNetworkInteractions(networkElements, simulation, config);
      
      // Add controls and legend
      this.addNetworkControls(svg, config);
      this.addNetworkLegend(svg, config);
      
      // Add minimap if enabled
      if (config.showMinimap) {
        this.addMinimap(svg, nodes, links, config);
      }
      
      // Start simulation
      this.startSimulation(simulation, networkElements, config);

      // Register chart
      this.registerChart(containerId, 'networkDiagram', {
        svg,
        chartArea,
        simulation,
        nodes,
        links,
        networkElements,
        config
      });

      return {
        svg,
        chartArea,
        simulation,
        nodes,
        links,
        networkElements,
        config
      };
    }

    /**
     * Process network data
     */
    processNetworkData(data, config) {
      let nodes = [];
      let links = [];

      if (data.nodes && data.links) {
        // Direct node-link format
        nodes = data.nodes.map(n => ({
          id: n.id,
          name: n.name || n.id,
          type: n.type || 'field',
          group: n.group || 0,
          size: n.size || 1,
          metadata: n.metadata || {},
          ...n
        }));

        links = data.links.map(l => ({
          source: l.source,
          target: l.target,
          type: l.type || 'relates',
          strength: l.strength || 1,
          metadata: l.metadata || {},
          ...l
        }));
      } else if (data.datamodels) {
        // CIM data model format
        const result = this.convertCIMToNetwork(data.datamodels, config);
        nodes = result.nodes;
        links = result.links;
      } else if (data.fields) {
        // Field relationship format
        const result = this.convertFieldsToNetwork(data.fields, config);
        nodes = result.nodes;
        links = result.links;
      }

      // Add calculated properties
      this.enrichNodes(nodes, links);
      this.enrichLinks(links, nodes);

      return { nodes, links };
    }

    /**
     * Convert CIM data models to network format
     */
    convertCIMToNetwork(datamodels, config) {
      const nodes = [];
      const links = [];
      
      datamodels.forEach(dm => {
        // Add data model node
        nodes.push({
          id: dm.name,
          name: dm.displayName || dm.name,
          type: 'datamodel',
          group: 0,
          size: dm.fieldCount || 1,
          metadata: {
            description: dm.description,
            compliance: dm.compliance,
            fieldCount: dm.fieldCount
          }
        });

        // Add field nodes and links
        if (dm.fields) {
          dm.fields.forEach(field => {
            const fieldId = `${dm.name}.${field.name}`;
            
            nodes.push({
              id: fieldId,
              name: field.name,
              type: 'field',
              group: this.getFieldGroup(field),
              size: field.coverage || 1,
              metadata: {
                datamodel: dm.name,
                required: field.required,
                recommended: field.recommended,
                type: field.type,
                coverage: field.coverage
              }
            });

            // Link field to data model
            links.push({
              source: dm.name,
              target: fieldId,
              type: 'contains',
              strength: 1
            });

            // Add validation links
            if (field.hasValidation) {
              const validationId = `${fieldId}.validation`;
              nodes.push({
                id: validationId,
                name: 'Validation',
                type: 'validation',
                group: 3,
                size: 0.5,
                metadata: {
                  field: field.name,
                  regex: field.validationRegex
                }
              });

              links.push({
                source: fieldId,
                target: validationId,
                type: 'validates',
                strength: 0.8
              });
            }
          });
        }
      });

      return { nodes, links };
    }

    /**
     * Convert fields to network format
     */
    convertFieldsToNetwork(fields, config) {
      const nodes = [];
      const links = [];
      
      // Group fields by category
      const categories = _.groupBy(fields, f => f.category || 'uncategorized');
      
      Object.entries(categories).forEach(([category, categoryFields]) => {
        // Add category node
        const categoryId = `category.${category}`;
        nodes.push({
          id: categoryId,
          name: category,
          type: 'category',
          group: 0,
          size: categoryFields.length,
          metadata: {
            fieldCount: categoryFields.length
          }
        });

        // Add field nodes
        categoryFields.forEach(field => {
          nodes.push({
            id: field.id || field.name,
            name: field.name,
            type: 'field',
            group: this.getFieldGroup(field),
            size: field.usage || 1,
            metadata: field
          });

          // Link to category
          links.push({
            source: categoryId,
            target: field.id || field.name,
            type: 'contains',
            strength: 1
          });
        });
      });

      // Add field relationships
      fields.forEach(field => {
        if (field.relatedFields) {
          field.relatedFields.forEach(relatedField => {
            links.push({
              source: field.id || field.name,
              target: relatedField.id || relatedField.name,
              type: 'relates',
              strength: relatedField.strength || 0.5
            });
          });
        }
      });

      return { nodes, links };
    }

    /**
     * Get field group based on properties
     */
    getFieldGroup(field) {
      if (field.required) return 1;
      if (field.recommended) return 2;
      if (field.hasValidation) return 3;
      return 4;
    }

    /**
     * Enrich nodes with calculated properties
     */
    enrichNodes(nodes, links) {
      nodes.forEach(node => {
        // Calculate degree (number of connections)
        node.degree = links.filter(l => 
          l.source === node.id || l.target === node.id
        ).length;
        
        // Calculate betweenness centrality (simplified)
        node.centrality = this.calculateCentrality(node, nodes, links);
        
        // Set visual properties
        const nodeType = this.nodeTypes[node.type] || this.nodeTypes.field;
        node.radius = nodeType.radius * Math.sqrt(node.size || 1);
        node.color = nodeType.color;
        node.shape = nodeType.shape;
      });
    }

    /**
     * Enrich links with calculated properties
     */
    enrichLinks(links, nodes) {
      links.forEach(link => {
        const linkType = this.linkTypes[link.type] || this.linkTypes.relates;
        link.color = linkType.color;
        link.width = linkType.width * (link.strength || 1);
        link.dashArray = linkType.dash;
      });
    }

    /**
     * Calculate simple centrality measure
     */
    calculateCentrality(node, nodes, links) {
      // Simple degree centrality normalized by max possible connections
      const maxConnections = nodes.length - 1;
      return maxConnections > 0 ? node.degree / maxConnections : 0;
    }

    /**
     * Create zoomable chart area
     */
    createZoomableArea(svg, config) {
      const zoomBehavior = d3.zoom()
        .scaleExtent([0.1, 10])
        .on('zoom', (event) => {
          chartArea.attr('transform', event.transform);
        });

      if (config.enableZoom) {
        svg.call(zoomBehavior);
      }

      const chartArea = svg.append('g')
        .attr('class', 'network-chart-area')
        .attr('transform', `translate(${config.margin.left}, ${config.margin.top})`);

      return { chartArea, zoomBehavior };
    }

    /**
     * Create force simulation
     */
    createForceSimulation(nodes, links, config) {
      const width = config.width - config.margin.left - config.margin.right;
      const height = config.height - config.margin.top - config.margin.bottom;

      return d3.forceSimulation(nodes)
        .force('link', d3.forceLink(links)
          .id(d => d.id)
          .strength(l => l.strength * this.forceStrength.link)
          .distance(l => this.getLinkDistance(l))
        )
        .force('charge', d3.forceManyBody()
          .strength(d => this.getChargeStrength(d))
        )
        .force('center', d3.forceCenter(width / 2, height / 2)
          .strength(this.forceStrength.center)
        )
        .force('collision', d3.forceCollide()
          .radius(d => d.radius + 5)
          .strength(this.forceStrength.collision)
        );
    }

    /**
     * Get link distance based on type and strength
     */
    getLinkDistance(link) {
      const baseDistance = 100;
      const typeMultiplier = {
        contains: 0.8,
        validates: 1.2,
        relates: 1.0,
        depends: 1.5
      };
      
      return baseDistance * (typeMultiplier[link.type] || 1) / Math.sqrt(link.strength || 1);
    }

    /**
     * Get charge strength based on node properties
     */
    getChargeStrength(node) {
      const baseStrength = this.forceStrength.charge;
      const sizeMultiplier = Math.sqrt(node.size || 1);
      const typeMultiplier = {
        datamodel: 2,
        category: 1.5,
        field: 1,
        validation: 0.5,
        compliance: 1.2
      };
      
      return baseStrength * sizeMultiplier * (typeMultiplier[node.type] || 1);
    }

    /**
     * Create network elements
     */
    createNetworkElements(chartArea, nodes, links, config) {
      // Create groups for different element types
      const linkGroup = chartArea.append('g').attr('class', 'links');
      const nodeGroup = chartArea.append('g').attr('class', 'nodes');
      const labelGroup = chartArea.append('g').attr('class', 'labels');

      // Create links
      const linkElements = linkGroup.selectAll('line')
        .data(links)
        .enter()
        .append('line')
        .attr('class', 'network-link')
        .attr('stroke', d => d.color)
        .attr('stroke-width', d => d.width)
        .attr('stroke-dasharray', d => d.dashArray)
        .attr('opacity', 0.8);

      // Create nodes
      const nodeElements = nodeGroup.selectAll('.network-node')
        .data(nodes)
        .enter()
        .append('g')
        .attr('class', 'network-node')
        .call(this.createDragBehavior());

      // Add node shapes
      this.addNodeShapes(nodeElements);

      // Create labels
      const labelElements = this.createNodeLabels(labelGroup, nodes, config);

      return {
        linkGroup,
        nodeGroup,
        labelGroup,
        linkElements,
        nodeElements,
        labelElements
      };
    }

    /**
     * Add node shapes based on type
     */
    addNodeShapes(nodeElements) {
      nodeElements.each(function(d) {
        const node = d3.select(this);
        
        switch (d.shape) {
          case 'circle':
            node.append('circle')
              .attr('r', d.radius)
              .attr('fill', d.color)
              .attr('stroke', '#fff')
              .attr('stroke-width', 2);
            break;
            
          case 'square':
            const size = d.radius * 1.4;
            node.append('rect')
              .attr('width', size)
              .attr('height', size)
              .attr('x', -size/2)
              .attr('y', -size/2)
              .attr('fill', d.color)
              .attr('stroke', '#fff')
              .attr('stroke-width', 2);
            break;
            
          case 'diamond':
            const points = [
              [0, -d.radius],
              [d.radius, 0],
              [0, d.radius],
              [-d.radius, 0]
            ];
            node.append('polygon')
              .attr('points', points.map(p => p.join(',')).join(' '))
              .attr('fill', d.color)
              .attr('stroke', '#fff')
              .attr('stroke-width', 2);
            break;
            
          case 'triangle':
            const triPoints = [
              [0, -d.radius],
              [d.radius * 0.866, d.radius * 0.5],
              [-d.radius * 0.866, d.radius * 0.5]
            ];
            node.append('polygon')
              .attr('points', triPoints.map(p => p.join(',')).join(' '))
              .attr('fill', d.color)
              .attr('stroke', '#fff')
              .attr('stroke-width', 2);
            break;
            
          default:
            node.append('circle')
              .attr('r', d.radius)
              .attr('fill', d.color)
              .attr('stroke', '#fff')
              .attr('stroke-width', 2);
        }
      });
    }

    /**
     * Create node labels
     */
    createNodeLabels(labelGroup, nodes, config) {
      if (!this.showLabels) return null;

      return labelGroup.selectAll('text')
        .data(nodes)
        .enter()
        .append('text')
        .attr('class', 'node-label')
        .attr('text-anchor', 'middle')
        .attr('dy', d => d.radius + 15)
        .attr('font-size', '10px')
        .attr('fill', this.currentTheme.text)
        .text(d => d.name.length > 15 ? d.name.substring(0, 12) + '...' : d.name);
    }

    /**
     * Add network interactions
     */
    addNetworkInteractions(networkElements, simulation, config) {
      // Add hover effects
      this.addNodeHoverEffects(networkElements.nodeElements);
      
      // Add click interactions
      this.addNodeClickInteractions(networkElements.nodeElements, config);
      
      // Add tooltips
      this.addNetworkTooltips(networkElements.nodeElements, networkElements.linkElements, config);
      
      // Add context menu
      this.addNetworkContextMenu(networkElements.nodeElements, config);
    }

    /**
     * Add hover effects
     */
    addNodeHoverEffects(nodeElements) {
      nodeElements
        .on('mouseenter', function(event, d) {
          d3.select(this)
            .transition()
            .duration(200)
            .style('transform', 'scale(1.2)');
            
          // Highlight connected nodes and links
          d3.selectAll('.network-link')
            .transition()
            .duration(200)
            .attr('opacity', l => 
              (l.source.id === d.id || l.target.id === d.id) ? 1 : 0.2
            );
        })
        .on('mouseleave', function(event, d) {
          d3.select(this)
            .transition()
            .duration(200)
            .style('transform', 'scale(1)');
            
          d3.selectAll('.network-link')
            .transition()
            .duration(200)
            .attr('opacity', 0.8);
        });
    }

    /**
     * Add click interactions
     */
    addNodeClickInteractions(nodeElements, config) {
      nodeElements.on('click', (event, d) => {
        event.stopPropagation();
        
        // Toggle node selection
        d.selected = !d.selected;
        
        // Update visual state
        d3.select(event.currentTarget)
          .select('circle, rect, polygon')
          .attr('stroke', d.selected ? this.currentTheme.accent : '#fff')
          .attr('stroke-width', d.selected ? 4 : 2);
        
        // Trigger selection event
        $(document).trigger('network:nodeSelected', { node: d, selected: d.selected });
      });
    }

    /**
     * Add network tooltips
     */
    addNetworkTooltips(nodeElements, linkElements, config) {
      const tooltip = d3.select('body').append('div')
        .attr('class', 'network-tooltip')
        .style('opacity', 0)
        .style('position', 'absolute')
        .style('background', this.currentTheme.background)
        .style('border', `1px solid ${this.currentTheme.grid}`)
        .style('border-radius', '4px')
        .style('padding', '10px')
        .style('font-size', '12px')
        .style('color', this.currentTheme.text)
        .style('box-shadow', '0 2px 4px rgba(0,0,0,0.1)')
        .style('max-width', '300px');

      // Node tooltips
      nodeElements
        .on('mouseover', (event, d) => {
          tooltip.transition().duration(200).style('opacity', 0.9);
          
          let tooltipHtml = `<strong>${d.name}</strong><br/>`;
          tooltipHtml += `Type: ${d.type}<br/>`;
          tooltipHtml += `Connections: ${d.degree}<br/>`;
          
          if (d.metadata) {
            Object.entries(d.metadata).forEach(([key, value]) => {
              if (value !== null && value !== undefined) {
                tooltipHtml += `${key}: ${value}<br/>`;
              }
            });
          }
          
          tooltip.html(tooltipHtml)
            .style('left', (event.pageX + 10) + 'px')
            .style('top', (event.pageY - 28) + 'px');
        })
        .on('mouseout', () => {
          tooltip.transition().duration(500).style('opacity', 0);
        });

      // Link tooltips
      linkElements
        .on('mouseover', (event, d) => {
          tooltip.transition().duration(200).style('opacity', 0.9);
          
          let tooltipHtml = `<strong>Connection</strong><br/>`;
          tooltipHtml += `From: ${d.source.name}<br/>`;
          tooltipHtml += `To: ${d.target.name}<br/>`;
          tooltipHtml += `Type: ${d.type}<br/>`;
          tooltipHtml += `Strength: ${d.strength.toFixed(2)}<br/>`;
          
          tooltip.html(tooltipHtml)
            .style('left', (event.pageX + 10) + 'px')
            .style('top', (event.pageY - 28) + 'px');
        })
        .on('mouseout', () => {
          tooltip.transition().duration(500).style('opacity', 0);
        });
    }

    /**
     * Start simulation
     */
    startSimulation(simulation, networkElements, config) {
      simulation.on('tick', () => {
        // Update link positions
        networkElements.linkElements
          .attr('x1', d => d.source.x)
          .attr('y1', d => d.source.y)
          .attr('x2', d => d.target.x)
          .attr('y2', d => d.target.y);

        // Update node positions
        networkElements.nodeElements
          .attr('transform', d => `translate(${d.x}, ${d.y})`);

        // Update label positions
        if (networkElements.labelElements) {
          networkElements.labelElements
            .attr('x', d => d.x)
            .attr('y', d => d.y);
        }
      });
    }

    /**
     * Create drag behavior
     */
    createDragBehavior() {
      return d3.drag()
        .on('start', (event, d) => {
          if (!event.active) this.getSimulation().alphaTarget(0.3).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on('drag', (event, d) => {
          d.fx = event.x;
          d.fy = event.y;
        })
        .on('end', (event, d) => {
          if (!event.active) this.getSimulation().alphaTarget(0);
          d.fx = null;
          d.fy = null;
        });
    }

    /**
     * Get current simulation
     */
    getSimulation() {
      // Return the most recent simulation
      const charts = Array.from(this.charts.values());
      const networkChart = charts.find(c => c.type === 'networkDiagram');
      return networkChart ? networkChart.simulation : null;
    }

    /**
     * Add network controls
     */
    addNetworkControls(svg, config) {
      const controls = svg.append('g')
        .attr('class', 'network-controls')
        .attr('transform', `translate(10, ${config.height - 50})`);

      // Layout controls
      const layoutButtons = ['Force', 'Hierarchical', 'Circular', 'Grid'];
      layoutButtons.forEach((layout, i) => {
        controls.append('rect')
          .attr('x', i * 80)
          .attr('y', 0)
          .attr('width', 75)
          .attr('height', 25)
          .attr('fill', this.currentTheme.primary)
          .attr('stroke', this.currentTheme.grid)
          .style('cursor', 'pointer')
          .on('click', () => this.changeLayout(layout.toLowerCase()));

        controls.append('text')
          .attr('x', i * 80 + 37.5)
          .attr('y', 17)
          .attr('text-anchor', 'middle')
          .attr('fill', 'white')
          .attr('font-size', '11px')
          .style('cursor', 'pointer')
          .text(layout)
          .on('click', () => this.changeLayout(layout.toLowerCase()));
      });
    }

    /**
     * Add network legend
     */
    addNetworkLegend(svg, config) {
      const legend = svg.append('g')
        .attr('class', 'network-legend')
        .attr('transform', `translate(${config.width - 110}, ${config.margin.top})`);

      const legendData = Object.entries(this.nodeTypes);
      
      legendData.forEach(([type, props], i) => {
        const legendItem = legend.append('g')
          .attr('class', 'legend-item')
          .attr('transform', `translate(0, ${i * 30})`);

        // Add shape
        if (props.shape === 'circle') {
          legendItem.append('circle')
            .attr('r', 8)
            .attr('fill', props.color);
        } else if (props.shape === 'square') {
          legendItem.append('rect')
            .attr('width', 16)
            .attr('height', 16)
            .attr('x', -8)
            .attr('y', -8)
            .attr('fill', props.color);
        }

        legendItem.append('text')
          .attr('x', 15)
          .attr('dy', '0.35em')
          .attr('font-size', '12px')
          .attr('fill', this.currentTheme.text)
          .text(type.charAt(0).toUpperCase() + type.slice(1));
      });
    }

    /**
     * Change layout algorithm
     */
    changeLayout(layoutType) {
      console.log('Changing network layout to:', layoutType);
      // Implementation for different layout algorithms
    }

    /**
     * Setup force simulation
     */
    setupForceSimulation() {
      // Default force simulation parameters
      this.defaultForces = {
        link: { strength: 0.7, distance: 100 },
        charge: { strength: -300 },
        collision: { radius: 15, strength: 1 },
        center: { strength: 0.1 }
      };
    }

    /**
     * Setup node shapes
     */
    setupNodeShapes() {
      // Node shape generators
      this.shapeGenerators = {
        circle: (r) => `M 0,${-r} A ${r},${r} 0 1,1 0,${r} A ${r},${r} 0 1,1 0,${-r}`,
        square: (r) => `M ${-r},${-r} L ${r},${-r} L ${r},${r} L ${-r},${r} Z`,
        diamond: (r) => `M 0,${-r} L ${r},0 L 0,${r} L ${-r},0 Z`,
        triangle: (r) => `M 0,${-r} L ${r*0.866},${r*0.5} L ${-r*0.866},${r*0.5} Z`
      };
    }

    /**
     * Setup filtering controls
     */
    setupFilteringControls() {
      if (!this.enableFiltering) return;
      
      // Filter options
      this.filterOptions = {
        nodeType: null,
        linkType: null,
        minDegree: 0,
        maxDegree: Infinity,
        showIsolated: true
      };
    }

    /**
     * Filter network based on criteria
     */
    filterNetwork(filters) {
      // Implementation for network filtering
      console.log('Filtering network with:', filters);
    }

    /**
     * Add context menu
     */
    addNetworkContextMenu(nodeElements, config) {
      // Context menu implementation
      nodeElements.on('contextmenu', (event, d) => {
        event.preventDefault();
        console.log('Context menu for node:', d);
      });
    }

    /**
     * Export network diagram
     */
    exportNetwork(format = 'png') {
      console.log('Exporting network diagram as:', format);
    }

    /**
     * Add minimap
     */
    addMinimap(svg, nodes, links, config) {
      const minimapSize = 150;
      const minimap = svg.append('g')
        .attr('class', 'minimap')
        .attr('transform', `translate(${config.width - minimapSize - 20}, 20)`);

      // Minimap background
      minimap.append('rect')
        .attr('width', minimapSize)
        .attr('height', minimapSize)
        .attr('fill', this.currentTheme.background)
        .attr('stroke', this.currentTheme.grid)
        .attr('stroke-width', 1);

      // Simplified network representation
      // Implementation for minimap visualization
    }
  }

  return NetworkDiagram;
});
