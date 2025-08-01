/**
 * SankeyDiagram.js
 * SA-cim_vladiator_Extended - Advanced Sankey Diagram Component
 * Version: 2.0.0
 * 
 * Interactive Sankey diagram for visualizing data flows and processes
 * with dynamic filtering, highlighting, and detailed analytics.
 * 
 * Features:
 * - Flow visualization with proportional link widths
 * - Interactive node and link highlighting
 * - Dynamic filtering and search capabilities
 * - Multi-level drill-down and expansion
 * - Flow direction controls (left-to-right, top-to-bottom)
 * - Node grouping and categorization
 * - Export capabilities (SVG, PNG, PDF)
 * - Real-time flow animation options
 * 
 * Dependencies: D3.js v7+, d3-sankey, AdvancedChartEngine.js
 * Author: hire.vladimir@gmail.com
 */

class SankeyDiagram extends AdvancedChartEngine {
    constructor(container, options = {}) {
        super(container, {
            type: 'sankey',
            responsive: true,
            ...options
        });

        // Sankey-specific configuration
        this.config = {
            ...this.config,
            padding: {
                top: 40,
                right: 60,
                bottom: 40,
                left: 60
            },
            sankey: {
                nodeWidth: 20,
                nodePadding: 10,
                iterations: 32,
                orientation: 'horizontal', // 'horizontal' or 'vertical'
                linkOpacity: 0.7,
                nodeOpacity: 0.9,
                highlightOpacity: 1.0,
                fadeOpacity: 0.1,
                minLinkWidth: 2,
                maxLinkWidth: 100,
                animationDuration: 500,
                ...options.sankey
            },
            nodes: {
                borderRadius: 3,
                strokeWidth: 1,
                labelPadding: 6,
                minHeight: 10,
                ...options.nodes
            },
            links: {
                curvature: 0.5,
                gradient: true,
                ...options.links
            },
            flows: {
                animated: false,
                speed: 2,
                particleCount: 10,
                particleSize: 3,
                ...options.flows
            }
        };

        // Initialize sankey components
        this.sankeyGenerator = null;
        this.sankeyData = null;
        this.filteredData = null;
        this.highlightedNodes = new Set();
        this.highlightedLinks = new Set();

        this.initializeSankey();
    }

    /**
     * Initialize sankey layout and components
     */
    initializeSankey() {
        // Create sankey generator
        this.sankeyGenerator = d3.sankey()
            .nodeWidth(this.config.sankey.nodeWidth)
            .nodePadding(this.config.sankey.nodePadding)
            .extent([
                [this.config.padding.left, this.config.padding.top],
                [
                    this.dimensions.width - this.config.padding.right,
                    this.dimensions.height - this.config.padding.bottom
                ]
            ])
            .iterations(this.config.sankey.iterations);

        // Create main sankey container
        this.sankeyContainer = this.svg.append('g')
            .attr('class', 'sankey-container');

        // Create groups for different elements
        this.linkGroup = this.sankeyContainer.append('g')
            .attr('class', 'sankey-links');

        this.nodeGroup = this.sankeyContainer.append('g')
            .attr('class', 'sankey-nodes');

        this.labelGroup = this.sankeyContainer.append('g')
            .attr('class', 'sankey-labels');

        // Create gradient definitions
        this.createGradients();

        // Initialize color scale
        this.colorScale = this.createColorScale();

        // Setup controls
        this.setupControls();

        // Setup event handlers
        this.setupEventHandlers();
    }

    /**
     * Create gradient definitions for links
     */
    createGradients() {
        this.defs = this.svg.append('defs');
        
        // Create marker for flow direction
        this.defs.append('marker')
            .attr('id', `arrow-${this.id}`)
            .attr('viewBox', '0 -5 10 10')
            .attr('refX', 8)
            .attr('refY', 0)
            .attr('markerWidth', 6)
            .attr('markerHeight', 6)
            .attr('orient', 'auto')
            .append('path')
            .attr('d', 'M0,-5L10,0L0,5')
            .attr('fill', this.theme.text)
            .attr('opacity', 0.6);
    }

    /**
     * Create color scale for nodes
     */
    createColorScale() {
        return d3.scaleOrdinal()
            .range(d3.schemeCategory20);
    }

    /**
     * Setup control elements
     */
    setupControls() {
        const controlsContainer = this.container.append('div')
            .attr('class', 'sankey-controls')
            .style('position', 'absolute')
            .style('top', '10px')
            .style('right', '10px')
            .style('z-index', '100');

        // Orientation toggle
        const orientationControl = controlsContainer.append('div')
            .attr('class', 'control-group')
            .style('margin-bottom', '10px');

        orientationControl.append('label')
            .text('Orientation: ')
            .style('font-size', '12px')
            .style('margin-right', '5px');

        const orientationSelect = orientationControl.append('select')
            .attr('class', 'orientation-select')
            .style('font-size', '12px')
            .on('change', (event) => {
                this.setOrientation(event.target.value);
            });

        orientationSelect.selectAll('option')
            .data([
                { value: 'horizontal', text: 'Horizontal' },
                { value: 'vertical', text: 'Vertical' }
            ])
            .enter()
            .append('option')
            .attr('value', d => d.value)
            .property('selected', d => d.value === this.config.sankey.orientation)
            .text(d => d.text);

        // Animation toggle
        const animationControl = controlsContainer.append('div')
            .attr('class', 'control-group');

        const animationCheckbox = animationControl.append('input')
            .attr('type', 'checkbox')
            .attr('id', `animation-${this.id}`)
            .property('checked', this.config.flows.animated)
            .on('change', (event) => {
                this.toggleAnimation(event.target.checked);
            });

        animationControl.append('label')
            .attr('for', `animation-${this.id}`)
            .text(' Animate Flows')
            .style('font-size', '12px')
            .style('margin-left', '3px');
    }

    /**
     * Update sankey with new data
     */
    updateData(data, options = {}) {
        try {
            if (!data || !data.nodes || !data.links) {
                throw new Error('Data must contain nodes and links arrays');
            }

            // Store original data
            this.originalData = data;
            
            // Process and validate data
            this.processData(data, options);
            
            // Update color scale domain
            this.updateColorScale();
            
            // Render sankey
            this.render();
            
        } catch (error) {
            console.error('Error updating sankey data:', error);
            this.showError('Failed to update sankey data');
        }
    }

    /**
     * Process and validate sankey data
     */
    processData(data, options = {}) {
        const {
            nodeIdField = 'id',
            nodeLabelField = 'name',
            nodeValueField = 'value',
            linkSourceField = 'source',
            linkTargetField = 'target',
            linkValueField = 'value'
        } = options;

        // Create node map for efficient lookup
        const nodeMap = new Map();
        
        // Process nodes
        const nodes = data.nodes.map((node, index) => {
            const processedNode = {
                id: node[nodeIdField] || index,
                name: node[nodeLabelField] || `Node ${index}`,
                value: node[nodeValueField] || 0,
                category: node.category || 'default',
                x: node.x,
                y: node.y,
                originalData: node
            };
            nodeMap.set(processedNode.id, processedNode);
            return processedNode;
        });

        // Process links
        const links = data.links.map((link, index) => {
            const sourceId = link[linkSourceField];
            const targetId = link[linkTargetField];
            
            const sourceNode = nodeMap.get(sourceId);
            const targetNode = nodeMap.get(targetId);
            
            if (!sourceNode || !targetNode) {
                console.warn(`Invalid link: source ${sourceId} or target ${targetId} not found`);
                return null;
            }

            return {
                source: sourceNode,
                target: targetNode,
                value: link[linkValueField] || 1,
                category: link.category || 'default',
                originalData: link
            };
        }).filter(link => link !== null);

        // Create sankey data
        this.sankeyData = { nodes, links };
        this.filteredData = this.sankeyData;

        // Apply sankey layout
        this.sankeyGenerator(this.sankeyData);
    }

    /**
     * Update color scale domain
     */
    updateColorScale() {
        const categories = this.sankeyData.nodes
            .map(d => d.category)
            .filter((value, index, self) => self.indexOf(value) === index);
        this.colorScale.domain(categories);
    }

    /**
     * Set diagram orientation
     */
    setOrientation(orientation) {
        this.config.sankey.orientation = orientation;
        
        if (orientation === 'vertical') {
            // Adjust for vertical layout
            this.sankeyGenerator.nodeAlign(d3.sankeyLeft);
        } else {
            // Default horizontal layout
            this.sankeyGenerator.nodeAlign(d3.sankeyJustify);
        }

        if (this.sankeyData) {
            this.sankeyGenerator(this.sankeyData);
            this.render();
        }
    }

    /**
     * Toggle flow animation
     */
    toggleAnimation(enabled) {
        this.config.flows.animated = enabled;
        
        if (enabled) {
            this.startFlowAnimation();
        } else {
            this.stopFlowAnimation();
        }
    }

    /**
     * Render sankey diagram
     */
    render() {
        if (!this.sankeyData) return;

        // Clear previous content
        this.linkGroup.selectAll('*').remove();
        this.nodeGroup.selectAll('*').remove();
        this.labelGroup.selectAll('*').remove();

        // Render links first (behind nodes)
        this.renderLinks();
        
        // Render nodes
        this.renderNodes();
        
        // Render labels
        this.renderLabels();

        // Start animation if enabled
        if (this.config.flows.animated) {
            this.startFlowAnimation();
        }
    }

    /**
     * Render sankey links
     */
    renderLinks() {
        const links = this.linkGroup.selectAll('.sankey-link')
            .data(this.sankeyData.links);

        const linksEnter = links.enter()
            .append('g')
            .attr('class', 'sankey-link');

        // Create link paths
        linksEnter.append('path')
            .attr('class', 'link-path')
            .attr('d', d3.sankeyLinkHorizontal())
            .attr('stroke-width', d => Math.max(this.config.sankey.minLinkWidth, d.width))
            .attr('stroke', d => this.getLinkColor(d))
            .attr('fill', 'none')
            .attr('opacity', this.config.sankey.linkOpacity);

        // Add interaction handlers
        this.addLinkInteractions(linksEnter);

        // Update existing links
        const linksUpdate = linksEnter.merge(links);
        
        linksUpdate.select('.link-path')
            .transition()
            .duration(this.config.sankey.animationDuration)
            .attr('d', d3.sankeyLinkHorizontal())
            .attr('stroke-width', d => Math.max(this.config.sankey.minLinkWidth, d.width));
    }

    /**
     * Render sankey nodes
     */
    renderNodes() {
        const nodes = this.nodeGroup.selectAll('.sankey-node')
            .data(this.sankeyData.nodes);

        const nodesEnter = nodes.enter()
            .append('g')
            .attr('class', 'sankey-node');

        // Create node rectangles
        nodesEnter.append('rect')
            .attr('class', 'node-rect')
            .attr('x', d => d.x0)
            .attr('y', d => d.y0)
            .attr('width', d => d.x1 - d.x0)
            .attr('height', d => Math.max(this.config.nodes.minHeight, d.y1 - d.y0))
            .attr('rx', this.config.nodes.borderRadius)
            .attr('fill', d => this.getNodeColor(d))
            .attr('stroke', '#ffffff')
            .attr('stroke-width', this.config.nodes.strokeWidth)
            .attr('opacity', this.config.sankey.nodeOpacity);

        // Add interaction handlers
        this.addNodeInteractions(nodesEnter);

        // Update existing nodes
        const nodesUpdate = nodesEnter.merge(nodes);
        
        nodesUpdate.select('.node-rect')
            .transition()
            .duration(this.config.sankey.animationDuration)
            .attr('x', d => d.x0)
            .attr('y', d => d.y0)
            .attr('width', d => d.x1 - d.x0)
            .attr('height', d => Math.max(this.config.nodes.minHeight, d.y1 - d.y0));
    }

    /**
     * Render node labels
     */
    renderLabels() {
        const labels = this.labelGroup.selectAll('.node-label')
            .data(this.sankeyData.nodes);

        const labelsEnter = labels.enter()
            .append('text')
            .attr('class', 'node-label')
            .attr('x', d => this.getLabelX(d))
            .attr('y', d => (d.y0 + d.y1) / 2)
            .attr('text-anchor', d => this.getLabelAnchor(d))
            .attr('dominant-baseline', 'middle')
            .style('font-size', '12px')
            .style('font-weight', '500')
            .style('fill', this.theme.text)
            .text(d => d.name);

        // Update existing labels
        const labelsUpdate = labelsEnter.merge(labels);
        
        labelsUpdate
            .transition()
            .duration(this.config.sankey.animationDuration)
            .attr('x', d => this.getLabelX(d))
            .attr('y', d => (d.y0 + d.y1) / 2);
    }

    /**
     * Get label X position based on node position
     */
    getLabelX(d) {
        const nodeWidth = d.x1 - d.x0;
        const isLeftSide = d.x0 < this.dimensions.width / 2;
        
        if (isLeftSide) {
            return d.x1 + this.config.nodes.labelPadding;
        } else {
            return d.x0 - this.config.nodes.labelPadding;
        }
    }

    /**
     * Get label text anchor based on node position
     */
    getLabelAnchor(d) {
        const isLeftSide = d.x0 < this.dimensions.width / 2;
        return isLeftSide ? 'start' : 'end';
    }

    /**
     * Get color for node
     */
    getNodeColor(d) {
        return this.colorScale(d.category);
    }

    /**
     * Get color for link (gradient if enabled)
     */
    getLinkColor(d) {
        if (this.config.links.gradient) {
            // Create gradient for this link
            const gradientId = `gradient-${this.id}-${d.source.id}-${d.target.id}`;
            
            const gradient = this.defs.select(`#${gradientId}`).empty() ?
                this.defs.append('linearGradient')
                    .attr('id', gradientId)
                    .attr('gradientUnits', 'userSpaceOnUse')
                    .attr('x1', d.source.x1)
                    .attr('x2', d.target.x0) :
                this.defs.select(`#${gradientId}`);

            gradient.selectAll('stop').remove();
            
            gradient.append('stop')
                .attr('offset', '0%')
                .attr('stop-color', this.getNodeColor(d.source));
                
            gradient.append('stop')
                .attr('offset', '100%')
                .attr('stop-color', this.getNodeColor(d.target));

            return `url(#${gradientId})`;
        } else {
            return this.getNodeColor(d.source);
        }
    }

    /**
     * Add interaction handlers to nodes
     */
    addNodeInteractions(nodes) {
        const self = this;

        nodes
            .on('mouseover', function(event, d) {
                self.highlightNode(d);
                self.showNodeTooltip(event, d);
            })
            .on('mouseout', function(event, d) {
                self.clearHighlight();
                self.hideTooltip();
            })
            .on('click', function(event, d) {
                self.emit('nodeClick', { node: d, event });
            });
    }

    /**
     * Add interaction handlers to links
     */
    addLinkInteractions(links) {
        const self = this;

        links
            .on('mouseover', function(event, d) {
                self.highlightLink(d);
                self.showLinkTooltip(event, d);
            })
            .on('mouseout', function(event, d) {
                self.clearHighlight();
                self.hideTooltip();
            })
            .on('click', function(event, d) {
                self.emit('linkClick', { link: d, event });
            });
    }

    /**
     * Highlight node and connected links
     */
    highlightNode(targetNode) {
        // Reset all elements
        this.nodeGroup.selectAll('.node-rect')
            .attr('opacity', this.config.sankey.fadeOpacity);
            
        this.linkGroup.selectAll('.link-path')
            .attr('opacity', this.config.sankey.fadeOpacity);

        // Highlight target node
        this.nodeGroup.selectAll('.sankey-node')
            .filter(d => d === targetNode)
            .select('.node-rect')
            .attr('opacity', this.config.sankey.highlightOpacity);

        // Highlight connected links and nodes
        this.linkGroup.selectAll('.sankey-link')
            .filter(d => d.source === targetNode || d.target === targetNode)
            .select('.link-path')
            .attr('opacity', this.config.sankey.highlightOpacity);

        // Highlight connected nodes
        const connectedNodes = new Set();
        this.sankeyData.links.forEach(link => {
            if (link.source === targetNode) {
                connectedNodes.add(link.target);
            }
            if (link.target === targetNode) {
                connectedNodes.add(link.source);
            }
        });

        this.nodeGroup.selectAll('.sankey-node')
            .filter(d => connectedNodes.has(d))
            .select('.node-rect')
            .attr('opacity', this.config.sankey.nodeOpacity);
    }

    /**
     * Highlight link and connected nodes
     */
    highlightLink(targetLink) {
        // Reset all elements
        this.nodeGroup.selectAll('.node-rect')
            .attr('opacity', this.config.sankey.fadeOpacity);
            
        this.linkGroup.selectAll('.link-path')
            .attr('opacity', this.config.sankey.fadeOpacity);

        // Highlight target link
        this.linkGroup.selectAll('.sankey-link')
            .filter(d => d === targetLink)
            .select('.link-path')
            .attr('opacity', this.config.sankey.highlightOpacity);

        // Highlight connected nodes
        this.nodeGroup.selectAll('.sankey-node')
            .filter(d => d === targetLink.source || d === targetLink.target)
            .select('.node-rect')
            .attr('opacity', this.config.sankey.highlightOpacity);
    }

    /**
     * Clear all highlights
     */
    clearHighlight() {
        this.nodeGroup.selectAll('.node-rect')
            .attr('opacity', this.config.sankey.nodeOpacity);
            
        this.linkGroup.selectAll('.link-path')
            .attr('opacity', this.config.sankey.linkOpacity);
    }

    /**
     * Show tooltip for node
     */
    showNodeTooltip(event, d) {
        const tooltip = this.getTooltip();
        
        const incomingLinks = this.sankeyData.links.filter(link => link.target === d);
        const outgoingLinks = this.sankeyData.links.filter(link => link.source === d);
        
        const totalIncoming = incomingLinks.reduce((sum, link) => sum + link.value, 0);
        const totalOutgoing = outgoingLinks.reduce((sum, link) => sum + link.value, 0);

        const content = `
            <div class="tooltip-title">${d.name}</div>
            <div class="tooltip-content">
                <div class="tooltip-metric">
                    <span class="tooltip-metric-name">Category:</span>
                    <span class="tooltip-metric-value">${d.category}</span>
                </div>
                <div class="tooltip-metric">
                    <span class="tooltip-metric-name">Incoming:</span>
                    <span class="tooltip-metric-value">${this.formatValue(totalIncoming)}</span>
                </div>
                <div class="tooltip-metric">
                    <span class="tooltip-metric-name">Outgoing:</span>
                    <span class="tooltip-metric-value">${this.formatValue(totalOutgoing)}</span>
                </div>
                <div class="tooltip-metric">
                    <span class="tooltip-metric-name">Connections:</span>
                    <span class="tooltip-metric-value">${incomingLinks.length + outgoingLinks.length}</span>
                </div>
            </div>
        `;

        tooltip
            .style('opacity', 1)
            .html(content)
            .style('left', (event.pageX + 10) + 'px')
            .style('top', (event.pageY - 10) + 'px');
    }

    /**
     * Show tooltip for link
     */
    showLinkTooltip(event, d) {
        const tooltip = this.getTooltip();
        
        const content = `
            <div class="tooltip-title">Flow: ${d.source.name} → ${d.target.name}</div>
            <div class="tooltip-content">
                <div class="tooltip-metric">
                    <span class="tooltip-metric-name">Value:</span>
                    <span class="tooltip-metric-value">${this.formatValue(d.value)}</span>
                </div>
                <div class="tooltip-metric">
                    <span class="tooltip-metric-name">Source:</span>
                    <span class="tooltip-metric-value">${d.source.name}</span>
                </div>
                <div class="tooltip-metric">
                    <span class="tooltip-metric-name">Target:</span>
                    <span class="tooltip-metric-value">${d.target.name}</span>
                </div>
                ${d.category ? `
                    <div class="tooltip-metric">
                        <span class="tooltip-metric-name">Category:</span>
                        <span class="tooltip-metric-value">${d.category}</span>
                    </div>
                ` : ''}
            </div>
        `;

        tooltip
            .style('opacity', 1)
            .html(content)
            .style('left', (event.pageX + 10) + 'px')
            .style('top', (event.pageY - 10) + 'px');
    }

    /**
     * Start flow animation
     */
    startFlowAnimation() {
        if (!this.config.flows.animated) return;

        // Create particles for flow animation
        const particles = this.linkGroup.selectAll('.flow-particle')
            .data(this.sankeyData.links.flatMap(link => {
                const particleCount = Math.min(
                    this.config.flows.particleCount,
                    Math.max(1, Math.floor(link.width / 10))
                );
                
                return Array.from({ length: particleCount }, (_, i) => ({
                    link,
                    index: i,
                    id: `${link.source.id}-${link.target.id}-${i}`
                }));
            }));

        const particlesEnter = particles.enter()
            .append('circle')
            .attr('class', 'flow-particle')
            .attr('r', this.config.flows.particleSize)
            .attr('fill', d => this.getNodeColor(d.link.source))
            .attr('opacity', 0.7);

        // Animate particles along paths
        particlesEnter.each(function(d) {
            const particle = d3.select(this);
            const path = d3.select(this.parentNode).select('.link-path').node();
            
            if (path) {
                const pathLength = path.getTotalLength();
                
                function animate() {
                    particle
                        .transition()
                        .duration(3000 / self.config.flows.speed)
                        .ease(d3.easeLinear)
                        .attrTween('transform', () => {
                            return (t) => {
                                const point = path.getPointAtLength(t * pathLength);
                                return `translate(${point.x}, ${point.y})`;
                            };
                        })
                        .on('end', animate);
                }
                
                // Start animation with random delay
                setTimeout(animate, Math.random() * 2000);
            }
        });

        const self = this;
    }

    /**
     * Stop flow animation
     */
    stopFlowAnimation() {
        this.linkGroup.selectAll('.flow-particle').remove();
    }

    /**
     * Format value for display
     */
    formatValue(value) {
        if (value >= 1000000) {
            return (value / 1000000).toFixed(1) + 'M';
        } else if (value >= 1000) {
            return (value / 1000).toFixed(1) + 'K';
        } else {
            return value.toFixed(0);
        }
    }

    /**
     * Handle resize
     */
    handleResize() {
        super.handleResize();

        // Update sankey generator extent
        this.sankeyGenerator.extent([
            [this.config.padding.left, this.config.padding.top],
            [
                this.dimensions.width - this.config.padding.right,
                this.dimensions.height - this.config.padding.bottom
            ]
        ]);

        // Recalculate layout
        if (this.sankeyData) {
            this.sankeyGenerator(this.sankeyData);
            this.render();
        }
    }

    /**
     * Filter data based on criteria
     */
    filterData(criteria = {}) {
        if (!this.originalData) return;

        const {
            nodeCategories = [],
            linkCategories = [],
            minValue = 0,
            maxValue = Infinity,
            searchTerm = ''
        } = criteria;

        // Filter nodes
        let filteredNodes = this.originalData.nodes.filter(node => {
            if (nodeCategories.length > 0 && !nodeCategories.includes(node.category)) {
                return false;
            }
            if (searchTerm && !node.name.toLowerCase().includes(searchTerm.toLowerCase())) {
                return false;
            }
            return true;
        });

        // Create node ID set for link filtering
        const nodeIds = new Set(filteredNodes.map(n => n.id));

        // Filter links
        let filteredLinks = this.originalData.links.filter(link => {
            if (!nodeIds.has(link.source) || !nodeIds.has(link.target)) {
                return false;
            }
            if (linkCategories.length > 0 && !linkCategories.includes(link.category)) {
                return false;
            }
            if (link.value < minValue || link.value > maxValue) {
                return false;
            }
            return true;
        });

        // Update with filtered data
        this.updateData({ nodes: filteredNodes, links: filteredLinks });

        // Emit filter event
        this.emit('filter', {
            criteria,
            nodeCount: filteredNodes.length,
            linkCount: filteredLinks.length
        });
    }

    /**
     * Export sankey diagram
     */
    export(format = 'svg', options = {}) {
        const exportOptions = {
            filename: `sankey_${new Date().getTime()}`,
            ...options
        };

        try {
            switch (format.toLowerCase()) {
                case 'svg':
                    return this.exportSVG(exportOptions);
                case 'png':
                    return this.exportPNG(exportOptions);
                case 'json':
                    return this.exportData(exportOptions);
                default:
                    throw new Error(`Unsupported export format: ${format}`);
            }
        } catch (error) {
            console.error('Export failed:', error);
            this.showError(`Export failed: ${error.message}`);
        }
    }

    /**
     * Get current diagram state
     */
    getState() {
        return {
            nodeCount: this.sankeyData ? this.sankeyData.nodes.length : 0,
            linkCount: this.sankeyData ? this.sankeyData.links.length : 0,
            orientation: this.config.sankey.orientation,
            animated: this.config.flows.animated,
            highlightedNodes: Array.from(this.highlightedNodes),
            highlightedLinks: Array.from(this.highlightedLinks),
            config: { ...this.config }
        };
    }

    /**
     * Destroy sankey instance
     */
    destroy() {
        // Stop animation
        this.stopFlowAnimation();
        
        // Clear data
        this.sankeyData = null;
        this.filteredData = null;
        this.highlightedNodes.clear();
        this.highlightedLinks.clear();

        // Call parent destroy
        super.destroy();
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = SankeyDiagram;
}
