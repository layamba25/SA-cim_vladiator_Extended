/**
 * TreemapVisualization.js
 * SA-cim_vladiator_Extended - Advanced Treemap Visualization Component
 * Version: 2.0.0
 * 
 * Interactive treemap visualization for hierarchical data representation
 * with zoom, drill-down, and multiple layout algorithms.
 * 
 * Features:
 * - Hierarchical data visualization with nested rectangles
 * - Interactive zoom and drill-down navigation
 * - Multiple size and color encoding options
 * - Breadcrumb navigation for hierarchy levels
 * - Smooth transitions and animations
 * - Responsive design with adaptive labeling
 * - Export capabilities (SVG, PNG, PDF)
 * - Customizable color schemes and themes
 * 
 * Dependencies: D3.js v7+, AdvancedChartEngine.js
 * Author: hire.vladimir@gmail.com
 */

class TreemapVisualization extends AdvancedChartEngine {
    constructor(container, options = {}) {
        super(container, {
            type: 'treemap',
            responsive: true,
            ...options
        });

        // Treemap-specific configuration
        this.config = {
            ...this.config,
            padding: {
                top: 60,
                right: 20,
                bottom: 20,
                left: 20
            },
            treemap: {
                paddingInner: 1,
                paddingOuter: 2,
                cornerRadius: 3,
                minRectSize: 10,
                maxDepth: 4,
                transitionDuration: 750,
                labelThreshold: 30, // Minimum area for labels
                ...options.treemap
            },
            breadcrumb: {
                height: 30,
                itemPadding: 8,
                separator: ' > ',
                maxItems: 5,
                ...options.breadcrumb
            },
            colors: {
                scheme: 'category20',
                categorical: true,
                opacity: 0.8,
                hoverOpacity: 1.0,
                ...options.colors
            }
        };

        // Initialize treemap components
        this.treemapLayout = null;
        this.hierarchy = null;
        this.currentNode = null;
        this.breadcrumbPath = [];
        this.zoomStack = [];

        this.initializeTreemap();
    }

    /**
     * Initialize treemap layout and components
     */
    initializeTreemap() {
        // Create treemap layout
        this.treemapLayout = d3.treemap()
            .size([
                this.dimensions.width, 
                this.dimensions.height - this.config.breadcrumb.height
            ])
            .paddingInner(this.config.treemap.paddingInner)
            .paddingOuter(this.config.treemap.paddingOuter)
            .round(true);

        // Create breadcrumb container
        this.breadcrumbContainer = this.svg.append('g')
            .attr('class', 'breadcrumb-container')
            .attr('transform', `translate(0, 10)`);

        // Create main treemap container
        this.treemapContainer = this.svg.append('g')
            .attr('class', 'treemap-container')
            .attr('transform', `translate(0, ${this.config.breadcrumb.height})`);

        // Create clip path for smooth transitions
        this.treemapContainer.append('defs')
            .append('clipPath')
            .attr('id', `treemap-clip-${this.id}`)
            .append('rect')
            .attr('width', this.dimensions.width)
            .attr('height', this.dimensions.height - this.config.breadcrumb.height);

        // Create group for cells with clipping
        this.cellGroup = this.treemapContainer.append('g')
            .attr('class', 'cell-group')
            .attr('clip-path', `url(#treemap-clip-${this.id})`);

        // Initialize color scale
        this.colorScale = this.createColorScale();

        // Setup event handlers
        this.setupEventHandlers();
    }

    /**
     * Create color scale based on configuration
     */
    createColorScale() {
        const { scheme, categorical } = this.config.colors;
        
        if (categorical) {
            return d3.scaleOrdinal()
                .range(d3.schemeCategory20);
        } else {
            return d3.scaleSequential()
                .interpolator(d3.interpolateViridis);
        }
    }

    /**
     * Update treemap with new data
     */
    updateData(data, options = {}) {
        try {
            if (!data || (!Array.isArray(data) && typeof data !== 'object')) {
                throw new Error('Invalid data format for treemap');
            }

            // Store original data
            this.originalData = data;
            
            // Process data into hierarchy
            this.processData(data, options);
            
            // Update color scale domain
            this.updateColorScale();
            
            // Render treemap
            this.render();
            
        } catch (error) {
            console.error('Error updating treemap data:', error);
            this.showError('Failed to update treemap data');
        }
    }

    /**
     * Process data into D3 hierarchy format
     */
    processData(data, options = {}) {
        const {
            valueField = 'value',
            nameField = 'name',
            childrenField = 'children',
            categoryField = 'category'
        } = options;

        // Convert flat array to hierarchy if needed
        if (Array.isArray(data)) {
            data = this.convertToHierarchy(data, options);
        }

        // Create hierarchy
        this.hierarchy = d3.hierarchy(data)
            .sum(d => {
                const value = d[valueField] || 0;
                return value > 0 ? value : 0;
            })
            .sort((a, b) => b.value - a.value);

        // Apply treemap layout
        this.treemapLayout(this.hierarchy);

        // Set current node to root
        this.currentNode = this.hierarchy;
        this.breadcrumbPath = [this.hierarchy];
    }

    /**
     * Convert flat array to hierarchical structure
     */
    convertToHierarchy(flatData, options = {}) {
        const {
            parentField = 'parent',
            nameField = 'name',
            valueField = 'value'
        } = options;

        // Group by parent
        const grouped = d3.group(flatData, d => d[parentField] || 'root');
        
        function buildHierarchy(parentKey = 'root') {
            const children = grouped.get(parentKey) || [];
            return {
                name: parentKey === 'root' ? 'Root' : parentKey,
                children: children.map(item => {
                    const hasChildren = grouped.has(item[nameField]);
                    if (hasChildren) {
                        return buildHierarchy(item[nameField]);
                    } else {
                        return {
                            name: item[nameField],
                            value: item[valueField] || 1,
                            data: item
                        };
                    }
                })
            };
        }

        return buildHierarchy();
    }

    /**
     * Update color scale domain
     */
    updateColorScale() {
        if (this.config.colors.categorical) {
            const categories = this.hierarchy.descendants()
                .map(d => d.data.category || d.data.name)
                .filter((value, index, self) => self.indexOf(value) === index);
            this.colorScale.domain(categories);
        } else {
            const values = this.hierarchy.descendants()
                .filter(d => d.children === undefined)
                .map(d => d.value);
            this.colorScale.domain(d3.extent(values));
        }
    }

    /**
     * Render treemap visualization
     */
    render() {
        // Clear previous content
        this.cellGroup.selectAll('*').remove();

        // Render breadcrumb
        this.renderBreadcrumb();

        // Get visible nodes
        const nodes = this.getVisibleNodes();

        // Create cell groups
        const cells = this.cellGroup.selectAll('.cell')
            .data(nodes, d => d.data.name);

        // Remove exiting cells
        cells.exit()
            .transition()
            .duration(this.config.treemap.transitionDuration)
            .style('opacity', 0)
            .remove();

        // Create entering cells
        const cellsEnter = cells.enter()
            .append('g')
            .attr('class', 'cell')
            .style('opacity', 0);

        // Add rectangles
        cellsEnter.append('rect')
            .attr('class', 'cell-rect');

        // Add labels
        cellsEnter.append('text')
            .attr('class', 'cell-label');

        // Add value labels
        cellsEnter.append('text')
            .attr('class', 'cell-value');

        // Merge enter and update selections
        const cellsUpdate = cellsEnter.merge(cells);

        // Update cell positions and styles
        this.updateCells(cellsUpdate);

        // Add interaction handlers
        this.addCellInteractions(cellsUpdate);

        // Animate entrance
        cellsEnter
            .transition()
            .duration(this.config.treemap.transitionDuration)
            .style('opacity', 1);
    }

    /**
     * Get nodes visible at current zoom level
     */
    getVisibleNodes() {
        const nodes = this.currentNode.descendants();
        
        // Filter nodes based on current depth and size
        return nodes.filter(d => {
            const depth = d.depth - this.currentNode.depth;
            const area = (d.x1 - d.x0) * (d.y1 - d.y0);
            
            return depth <= 2 && 
                   area >= this.config.treemap.minRectSize &&
                   d !== this.currentNode;
        });
    }

    /**
     * Update cell positions and styles
     */
    updateCells(cells) {
        const self = this;

        // Update rectangles
        cells.select('.cell-rect')
            .transition()
            .duration(this.config.treemap.transitionDuration)
            .attr('x', d => d.x0)
            .attr('y', d => d.y0)
            .attr('width', d => Math.max(0, d.x1 - d.x0))
            .attr('height', d => Math.max(0, d.y1 - d.y0))
            .attr('rx', this.config.treemap.cornerRadius)
            .attr('fill', d => this.getCellColor(d))
            .attr('stroke', '#ffffff')
            .attr('stroke-width', 1)
            .style('opacity', this.config.colors.opacity);

        // Update labels
        cells.select('.cell-label')
            .transition()
            .duration(this.config.treemap.transitionDuration)
            .attr('x', d => (d.x0 + d.x1) / 2)
            .attr('y', d => (d.y0 + d.y1) / 2 - 5)
            .attr('text-anchor', 'middle')
            .attr('dominant-baseline', 'middle')
            .style('font-size', d => this.getLabelFontSize(d))
            .style('font-weight', '600')
            .style('fill', '#ffffff')
            .style('display', d => this.shouldShowLabel(d) ? 'block' : 'none')
            .text(d => this.truncateLabel(d.data.name, d));

        // Update value labels
        cells.select('.cell-value')
            .transition()
            .duration(this.config.treemap.transitionDuration)
            .attr('x', d => (d.x0 + d.x1) / 2)
            .attr('y', d => (d.y0 + d.y1) / 2 + 10)
            .attr('text-anchor', 'middle')
            .attr('dominant-baseline', 'middle')
            .style('font-size', d => Math.max(8, this.getLabelFontSize(d) - 2))
            .style('font-weight', '400')
            .style('fill', '#ffffff')
            .style('opacity', 0.9)
            .style('display', d => this.shouldShowValue(d) ? 'block' : 'none')
            .text(d => this.formatValue(d.value));
    }

    /**
     * Get color for cell based on data
     */
    getCellColor(d) {
        if (this.config.colors.categorical) {
            return this.colorScale(d.data.category || d.data.name);
        } else {
            return this.colorScale(d.value);
        }
    }

    /**
     * Calculate appropriate font size for label
     */
    getLabelFontSize(d) {
        const area = (d.x1 - d.x0) * (d.y1 - d.y0);
        const minSize = 8;
        const maxSize = 16;
        
        if (area < 1000) return minSize;
        if (area > 10000) return maxSize;
        
        return minSize + (maxSize - minSize) * (area - 1000) / 9000;
    }

    /**
     * Determine if label should be shown
     */
    shouldShowLabel(d) {
        const area = (d.x1 - d.x0) * (d.y1 - d.y0);
        return area >= this.config.treemap.labelThreshold;
    }

    /**
     * Determine if value should be shown
     */
    shouldShowValue(d) {
        const area = (d.x1 - d.x0) * (d.y1 - d.y0);
        return area >= this.config.treemap.labelThreshold * 2;
    }

    /**
     * Truncate label to fit rectangle
     */
    truncateLabel(text, d) {
        const maxWidth = (d.x1 - d.x0) - 10;
        const fontSize = this.getLabelFontSize(d);
        const maxChars = Math.floor(maxWidth / (fontSize * 0.6));
        
        if (text.length <= maxChars) return text;
        
        return text.substring(0, maxChars - 3) + '...';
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
            return value.toString();
        }
    }

    /**
     * Add interaction handlers to cells
     */
    addCellInteractions(cells) {
        const self = this;

        cells
            .on('mouseover', function(event, d) {
                // Highlight cell
                d3.select(this)
                    .select('.cell-rect')
                    .style('opacity', self.config.colors.hoverOpacity)
                    .attr('stroke-width', 2);

                // Show tooltip
                self.showTooltip(event, d);
            })
            .on('mouseout', function(event, d) {
                // Reset cell
                d3.select(this)
                    .select('.cell-rect')
                    .style('opacity', self.config.colors.opacity)
                    .attr('stroke-width', 1);

                // Hide tooltip
                self.hideTooltip();
            })
            .on('click', function(event, d) {
                if (d.children) {
                    self.zoomToNode(d);
                }
            })
            .on('dblclick', function(event, d) {
                if (self.currentNode.parent) {
                    self.zoomOut();
                }
            });
    }

    /**
     * Zoom to specific node
     */
    zoomToNode(node) {
        if (!node.children) return;

        // Update zoom stack
        this.zoomStack.push(this.currentNode);
        this.currentNode = node;
        this.breadcrumbPath.push(node);

        // Update treemap layout for new root
        const x = node.x0;
        const y = node.y0;
        const k = Math.min(
            this.dimensions.width / (node.x1 - node.x0),
            (this.dimensions.height - this.config.breadcrumb.height) / (node.y1 - node.y0)
        );

        // Recalculate layout
        this.treemapLayout(node);

        // Re-render with new data
        this.render();

        // Trigger zoom event
        this.emit('zoom', {
            node: node,
            depth: node.depth,
            path: this.breadcrumbPath.map(d => d.data.name)
        });
    }

    /**
     * Zoom out to parent level
     */
    zoomOut() {
        if (this.zoomStack.length === 0) return;

        // Restore previous node
        this.currentNode = this.zoomStack.pop();
        this.breadcrumbPath.pop();

        // Recalculate layout
        this.treemapLayout(this.currentNode);

        // Re-render
        this.render();

        // Trigger zoom event
        this.emit('zoomOut', {
            node: this.currentNode,
            depth: this.currentNode.depth,
            path: this.breadcrumbPath.map(d => d.data.name)
        });
    }

    /**
     * Reset zoom to root level
     */
    resetZoom() {
        if (this.breadcrumbPath.length <= 1) return;

        // Reset to root
        this.currentNode = this.hierarchy;
        this.breadcrumbPath = [this.hierarchy];
        this.zoomStack = [];

        // Recalculate layout
        this.treemapLayout(this.hierarchy);

        // Re-render
        this.render();

        // Trigger reset event
        this.emit('resetZoom', {
            node: this.currentNode
        });
    }

    /**
     * Render breadcrumb navigation
     */
    renderBreadcrumb() {
        const breadcrumbData = this.breadcrumbPath.slice();
        
        // Limit breadcrumb items
        if (breadcrumbData.length > this.config.breadcrumb.maxItems) {
            breadcrumbData.splice(1, breadcrumbData.length - this.config.breadcrumb.maxItems);
            breadcrumbData.splice(1, 0, { data: { name: '...' }, isEllipsis: true });
        }

        // Clear previous breadcrumb
        this.breadcrumbContainer.selectAll('*').remove();

        let x = 0;
        
        breadcrumbData.forEach((node, index) => {
            const isLast = index === breadcrumbData.length - 1;
            const isEllipsis = node.isEllipsis;

            // Create breadcrumb item
            const item = this.breadcrumbContainer.append('g')
                .attr('class', 'breadcrumb-item')
                .attr('transform', `translate(${x}, 0)`);

            // Add background
            const textWidth = node.data.name.length * 8 + this.config.breadcrumb.itemPadding * 2;
            
            item.append('rect')
                .attr('width', textWidth)
                .attr('height', this.config.breadcrumb.height)
                .attr('rx', 3)
                .attr('fill', isLast ? this.theme.primary : this.theme.secondary)
                .attr('stroke', this.theme.grid)
                .style('opacity', 0.8);

            // Add text
            item.append('text')
                .attr('x', textWidth / 2)
                .attr('y', this.config.breadcrumb.height / 2)
                .attr('text-anchor', 'middle')
                .attr('dominant-baseline', 'middle')
                .style('font-size', '12px')
                .style('font-weight', isLast ? '600' : '400')
                .style('fill', '#ffffff')
                .text(node.data.name);

            // Add click handler (except for ellipsis and last item)
            if (!isEllipsis && !isLast) {
                item
                    .style('cursor', 'pointer')
                    .on('click', () => {
                        const targetIndex = this.breadcrumbPath.indexOf(node);
                        if (targetIndex >= 0) {
                            // Remove nodes after target
                            this.breadcrumbPath = this.breadcrumbPath.slice(0, targetIndex + 1);
                            this.currentNode = node;
                            
                            // Recalculate layout
                            this.treemapLayout(this.currentNode);
                            
                            // Re-render
                            this.render();
                        }
                    });
            }

            x += textWidth + 5;

            // Add separator
            if (!isLast) {
                this.breadcrumbContainer.append('text')
                    .attr('x', x - 3)
                    .attr('y', this.config.breadcrumb.height / 2)
                    .attr('text-anchor', 'middle')
                    .attr('dominant-baseline', 'middle')
                    .style('font-size', '12px')
                    .style('fill', this.theme.text)
                    .text(this.config.breadcrumb.separator);
            }
        });
    }

    /**
     * Show tooltip for cell
     */
    showTooltip(event, d) {
        const tooltip = this.getTooltip();
        
        const content = `
            <div class="tooltip-title">${d.data.name}</div>
            <div class="tooltip-content">
                <div class="tooltip-metric">
                    <span class="tooltip-metric-name">Value:</span>
                    <span class="tooltip-metric-value">${this.formatValue(d.value)}</span>
                </div>
                <div class="tooltip-metric">
                    <span class="tooltip-metric-name">Depth:</span>
                    <span class="tooltip-metric-value">${d.depth}</span>
                </div>
                ${d.children ? `
                    <div class="tooltip-metric">
                        <span class="tooltip-metric-name">Children:</span>
                        <span class="tooltip-metric-value">${d.children.length}</span>
                    </div>
                ` : ''}
                ${d.data.category ? `
                    <div class="tooltip-metric">
                        <span class="tooltip-metric-name">Category:</span>
                        <span class="tooltip-metric-value">${d.data.category}</span>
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
     * Setup event handlers
     */
    setupEventHandlers() {
        super.setupEventHandlers();

        // Handle keyboard navigation
        d3.select(window).on(`keydown.treemap-${this.id}`, (event) => {
            if (!this.container.node().contains(document.activeElement)) return;

            switch (event.key) {
                case 'Escape':
                    this.resetZoom();
                    break;
                case 'Backspace':
                    this.zoomOut();
                    break;
            }
        });
    }

    /**
     * Handle resize
     */
    handleResize() {
        super.handleResize();

        // Update treemap layout size
        this.treemapLayout.size([
            this.dimensions.width,
            this.dimensions.height - this.config.breadcrumb.height
        ]);

        // Update clip path
        this.treemapContainer.select(`#treemap-clip-${this.id} rect`)
            .attr('width', this.dimensions.width)
            .attr('height', this.dimensions.height - this.config.breadcrumb.height);

        // Recalculate layout
        if (this.hierarchy) {
            this.treemapLayout(this.currentNode);
            this.render();
        }
    }

    /**
     * Export treemap as different formats
     */
    export(format = 'svg', options = {}) {
        const exportOptions = {
            filename: `treemap_${new Date().getTime()}`,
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
     * Get current treemap state
     */
    getState() {
        return {
            currentNode: this.currentNode ? this.currentNode.data.name : null,
            breadcrumbPath: this.breadcrumbPath.map(d => d.data.name),
            zoomLevel: this.breadcrumbPath.length - 1,
            visibleNodes: this.getVisibleNodes().length,
            config: { ...this.config }
        };
    }

    /**
     * Destroy treemap instance
     */
    destroy() {
        // Remove event listeners
        d3.select(window).on(`keydown.treemap-${this.id}`, null);
        
        // Clear data
        this.hierarchy = null;
        this.currentNode = null;
        this.breadcrumbPath = [];
        this.zoomStack = [];

        // Call parent destroy
        super.destroy();
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = TreemapVisualization;
}
