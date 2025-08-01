/**
 * Advanced Query Builder Component
 * Provides visual query construction with real-time validation and SPL generation
 */

define([
  "jquery",
  "underscore",
  "splunkjs/mvc",
  "./FieldAutocomplete",
], function ($, _, mvc, FieldAutocomplete) {
  "use strict";

  class QueryBuilder {
    constructor(options = {}) {
      this.options = {
        containerId: options.containerId || "query-builder",
        dataModelManager: options.dataModelManager || null,
        searchEngine: options.searchEngine || null,
        onQueryChange: options.onQueryChange || null,
        onValidationChange: options.onValidationChange || null,
        enableValidation: options.enableValidation !== false,
        enableSyntaxHighlighting: options.enableSyntaxHighlighting !== false,
        maxFilters: options.maxFilters || 20,
        debounceDelay: options.debounceDelay || 500,
      };

      this.currentDataModel = null;
      this.fields = [];
      this.filters = [];
      this.fieldAutocomplete = null;
      this.validationTimeout = null;
      this.lastValidQuery = "";

      this.queryComponents = {
        baseSearch: "",
        selectedFields: [],
        filters: [],
        statistical: null,
        sorting: [],
        limit: 1000,
      };

      this.initialize();
    }

    /**
     * Initialize the query builder
     */
    initialize() {
      this.createHTML();
      this.initializeComponents();
      this.bindEvents();
      console.log("QueryBuilder initialized");
    }

    /**
     * Create the HTML structure
     */
    createHTML() {
      const container = $(`#${this.options.containerId}`);
      if (container.length === 0) {
        console.error(`Container #${this.options.containerId} not found`);
        return;
      }

      const html = `
                <div class="query-builder-wrapper">
                    <!-- Data Model Selection -->
                    <div class="query-section" id="datamodel-section">
                        <h4 class="section-title">
                            <i class="icon-database"></i>
                            Data Model Selection
                        </h4>
                        <select id="query-datamodel-selector" class="form-control">
                            <option value="">Select a data model...</option>
                        </select>
                        <div class="datamodel-info" id="datamodel-info" style="display: none;">
                            <div class="info-item">
                                <strong>Fields:</strong> <span id="field-count">0</span>
                            </div>
                            <div class="info-item">
                                <strong>Objects:</strong> <span id="object-count">0</span>
                            </div>
                        </div>
                    </div>

                    <!-- Field Selection -->
                    <div class="query-section" id="field-selection-section">
                        <h4 class="section-title">
                            <i class="icon-list"></i>
                            Field Selection
                            <span class="field-counter">(<span id="selected-field-count">0</span> selected)</span>
                        </h4>
                        
                        <div class="field-selection-controls">
                            <div id="field-autocomplete-container"></div>
                            <div class="field-selection-buttons">
                                <button type="button" class="btn btn-sm btn-outline" id="select-all-fields">Select All</button>
                                <button type="button" class="btn btn-sm btn-outline" id="select-required-fields">Required Only</button>
                                <button type="button" class="btn btn-sm btn-outline" id="clear-field-selection">Clear All</button>
                            </div>
                        </div>
                        
                        <div class="selected-fields-container">
                            <div id="selected-fields-list" class="selected-fields-list">
                                <div class="no-fields-message">No fields selected</div>
                            </div>
                        </div>
                    </div>

                    <!-- Filter Builder -->
                    <div class="query-section" id="filter-section">
                        <h4 class="section-title">
                            <i class="icon-filter"></i>
                            Filters
                            <span class="filter-counter">(<span id="filter-count">0</span> filters)</span>
                        </h4>
                        
                        <div class="filter-controls">
                            <button type="button" class="btn btn-primary" id="add-filter-btn">
                                <i class="icon-plus"></i> Add Filter
                            </button>
                            <select id="filter-logic" class="form-control filter-logic-select">
                                <option value="AND">Match ALL filters (AND)</option>
                                <option value="OR">Match ANY filter (OR)</option>
                            </select>
                        </div>
                        
                        <div id="filters-container" class="filters-container">
                            <div class="no-filters-message">No filters added</div>
                        </div>
                    </div>

                    <!-- Statistical Operations -->
                    <div class="query-section" id="stats-section">
                        <h4 class="section-title">
                            <i class="icon-chart-bar"></i>
                            Statistical Operations
                        </h4>
                        
                        <div class="stats-controls">
                            <select id="stats-operation" class="form-control">
                                <option value="">None (Raw Results)</option>
                                <option value="count">Count Events</option>
                                <option value="timechart">Time Chart</option>
                                <option value="top">Top Values</option>
                                <option value="rare">Rare Values</option>
                                <option value="stats">Custom Statistics</option>
                            </select>
                            
                            <div id="stats-options" class="stats-options" style="display: none;">
                                <!-- Stats-specific options will be added here -->
                            </div>
                        </div>
                    </div>

                    <!-- Sort and Limit -->
                    <div class="query-section" id="output-section">
                        <h4 class="section-title">
                            <i class="icon-sort"></i>
                            Output Options
                        </h4>
                        
                        <div class="output-controls">
                            <div class="control-group">
                                <label for="sort-field">Sort By:</label>
                                <div class="sort-input-group">
                                    <input type="text" id="sort-field" class="form-control" placeholder="Field name" />
                                    <select id="sort-direction" class="form-control">
                                        <option value="asc">Ascending</option>
                                        <option value="desc">Descending</option>
                                    </select>
                                </div>
                            </div>
                            
                            <div class="control-group">
                                <label for="result-limit">Result Limit:</label>
                                <input type="number" id="result-limit" class="form-control" value="1000" min="1" max="50000" />
                            </div>
                        </div>
                    </div>

                    <!-- Query Preview -->
                    <div class="query-section" id="query-preview-section">
                        <h4 class="section-title">
                            <i class="icon-code"></i>
                            Generated Query
                            <div class="query-actions">
                                <button type="button" class="btn btn-sm btn-outline" id="copy-query-btn">
                                    <i class="icon-copy"></i> Copy
                                </button>
                                <button type="button" class="btn btn-sm btn-outline" id="format-query-btn">
                                    <i class="icon-format"></i> Format
                                </button>
                                <button type="button" class="btn btn-sm btn-success" id="execute-query-btn" disabled>
                                    <i class="icon-play"></i> Execute
                                </button>
                            </div>
                        </h4>
                        
                        <div class="query-editor-container">
                            <textarea id="query-editor" class="query-editor" readonly placeholder="Select a data model to begin building your query..."></textarea>
                            <div id="query-validation" class="query-validation" style="display: none;">
                                <div class="validation-content">
                                    <!-- Validation messages will be displayed here -->
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `;

      container.html(html);
      this.cacheElements();
    }

    /**
     * Cache DOM elements
     */
    cacheElements() {
      this.$wrapper = $("#query-builder-wrapper");
      this.$dataModelSelector = $("#query-datamodel-selector");
      this.$dataModelInfo = $("#datamodel-info");
      this.$fieldAutocompleteContainer = $("#field-autocomplete-container");
      this.$selectedFieldsList = $("#selected-fields-list");
      this.$filtersContainer = $("#filters-container");
      this.$queryEditor = $("#query-editor");
      this.$queryValidation = $("#query-validation");
      this.$executeBtn = $("#execute-query-btn");
    }

    /**
     * Initialize components
     */
    initializeComponents() {
      // Initialize field autocomplete
      this.fieldAutocomplete = new FieldAutocomplete({
        containerId: "field-autocomplete-container",
        placeholder: "Search and select fields...",
        onSelect: this.onFieldSelected.bind(this),
      });

      // Load data models
      this.loadDataModels();
    }

    /**
     * Load available data models
     */
    loadDataModels() {
      if (this.options.dataModelManager) {
        this.options.dataModelManager
          .loadDataModels()
          .then((models) => {
            this.populateDataModelSelector(models);
          })
          .catch((error) => {
            console.error("Failed to load data models:", error);
          });
      }
    }

    /**
     * Populate data model selector
     */
    populateDataModelSelector(models) {
      this.$dataModelSelector
        .empty()
        .append('<option value="">Select a data model...</option>');

      models.forEach((model) => {
        this.$dataModelSelector.append(
          `<option value="${model.title}">${model.title}</option>`
        );
      });
    }

    /**
     * Bind event handlers
     */
    bindEvents() {
      // Data model selection
      this.$dataModelSelector.on("change", this.onDataModelChange.bind(this));

      // Field selection
      $("#select-all-fields").on("click", this.selectAllFields.bind(this));
      $("#select-required-fields").on(
        "click",
        this.selectRequiredFields.bind(this)
      );
      $("#clear-field-selection").on(
        "click",
        this.clearFieldSelection.bind(this)
      );

      // Filter management
      $("#add-filter-btn").on("click", this.addFilter.bind(this));
      $("#filter-logic").on("change", this.updateQuery.bind(this));
      $(document).on(
        "click",
        ".remove-filter-btn",
        this.removeFilter.bind(this)
      );
      $(document).on("change", ".filter-input", this.updateQuery.bind(this));

      // Statistical operations
      $("#stats-operation").on(
        "change",
        this.onStatsOperationChange.bind(this)
      );

      // Output options
      $("#sort-field, #sort-direction, #result-limit").on(
        "change input",
        this.updateQuery.bind(this)
      );

      // Query actions
      $("#copy-query-btn").on("click", this.copyQuery.bind(this));
      $("#format-query-btn").on("click", this.formatQuery.bind(this));
      $("#execute-query-btn").on("click", this.executeQuery.bind(this));
    }

    /**
     * Handle data model selection change
     */
    onDataModelChange(event) {
      const dataModel = $(event.target).val();
      this.currentDataModel = dataModel;

      if (dataModel) {
        this.loadDataModelFields(dataModel);
        this.updateDataModelInfo(dataModel);
      } else {
        this.clearDataModelFields();
        this.hideDataModelInfo();
      }

      this.updateQuery();
    }

    /**
     * Load fields for selected data model
     */
    loadDataModelFields(dataModel) {
      if (this.options.dataModelManager) {
        this.options.dataModelManager
          .getDataModelFields(dataModel)
          .then((fields) => {
            this.fields = fields;
            this.fieldAutocomplete.loadFields(fields);
            this.updateFieldSelectionUI();
          })
          .catch((error) => {
            console.error("Failed to load data model fields:", error);
          });
      }
    }

    /**
     * Update data model info display
     */
    updateDataModelInfo(dataModel) {
      if (this.options.dataModelManager) {
        this.options.dataModelManager
          .getDataModelDetails(dataModel)
          .then((details) => {
            $("#field-count").text(this.fields.length);
            $("#object-count").text(
              details.objects ? details.objects.length : 0
            );
            this.$dataModelInfo.show();
          })
          .catch((error) => {
            console.error("Failed to get data model details:", error);
          });
      }
    }

    /**
     * Handle field selection from autocomplete
     */
    onFieldSelected(field) {
      if (!this.isFieldSelected(field.name)) {
        this.addSelectedField(field);
        this.updateQuery();
      }

      // Clear autocomplete input
      this.fieldAutocomplete.clear();
    }

    /**
     * Check if field is already selected
     */
    isFieldSelected(fieldName) {
      return this.queryComponents.selectedFields.some(
        (f) => f.name === fieldName
      );
    }

    /**
     * Add field to selected list
     */
    addSelectedField(field) {
      this.queryComponents.selectedFields.push(field);
      this.updateSelectedFieldsDisplay();
      this.updateFieldCounter();
    }

    /**
     * Remove field from selected list
     */
    removeSelectedField(fieldName) {
      this.queryComponents.selectedFields =
        this.queryComponents.selectedFields.filter((f) => f.name !== fieldName);
      this.updateSelectedFieldsDisplay();
      this.updateFieldCounter();
      this.updateQuery();
    }

    /**
     * Update selected fields display
     */
    updateSelectedFieldsDisplay() {
      if (this.queryComponents.selectedFields.length === 0) {
        this.$selectedFieldsList.html(
          '<div class="no-fields-message">No fields selected</div>'
        );
        return;
      }

      let html = "";
      this.queryComponents.selectedFields.forEach((field) => {
        html += `
                    <div class="selected-field-item" data-field="${field.name}">
                        <span class="field-name">${
                          field.displayName || field.name
                        }</span>
                        <span class="field-type field-type-${field.type}">${
          field.type
        }</span>
                        ${
                          field.required
                            ? '<span class="field-badge field-required">Required</span>'
                            : ""
                        }
                        ${
                          field.recommended
                            ? '<span class="field-badge field-recommended">Recommended</span>'
                            : ""
                        }
                        <button type="button" class="remove-field-btn" data-field="${
                          field.name
                        }">
                            <i class="icon-x"></i>
                        </button>
                    </div>
                `;
      });

      this.$selectedFieldsList.html(html);

      // Bind remove buttons
      this.$selectedFieldsList.find(".remove-field-btn").on("click", (e) => {
        const fieldName = $(e.target).closest("button").data("field");
        this.removeSelectedField(fieldName);
      });
    }

    /**
     * Update field counter
     */
    updateFieldCounter() {
      $("#selected-field-count").text(
        this.queryComponents.selectedFields.length
      );
    }

    /**
     * Select all fields
     */
    selectAllFields() {
      this.queryComponents.selectedFields = [...this.fields];
      this.updateSelectedFieldsDisplay();
      this.updateFieldCounter();
      this.updateQuery();
    }

    /**
     * Select only required fields
     */
    selectRequiredFields() {
      this.queryComponents.selectedFields = this.fields.filter(
        (f) => f.required
      );
      this.updateSelectedFieldsDisplay();
      this.updateFieldCounter();
      this.updateQuery();
    }

    /**
     * Clear field selection
     */
    clearFieldSelection() {
      this.queryComponents.selectedFields = [];
      this.updateSelectedFieldsDisplay();
      this.updateFieldCounter();
      this.updateQuery();
    }

    /**
     * Add a new filter
     */
    addFilter() {
      if (this.filters.length >= this.options.maxFilters) {
        alert(`Maximum ${this.options.maxFilters} filters allowed`);
        return;
      }

      const filterId = "filter-" + Date.now();
      const filter = {
        id: filterId,
        field: "",
        operator: "=",
        value: "",
        enabled: true,
      };

      this.filters.push(filter);
      this.renderFilter(filter);
      this.updateFilterCounter();
      this.updateQuery();
    }

    /**
     * Render a filter component
     */
    renderFilter(filter) {
      const filterHtml = `
                <div class="filter-item" id="${filter.id}">
                    <div class="filter-controls">
                        <select class="filter-field filter-input" data-filter-id="${
                          filter.id
                        }">
                            <option value="">Select field...</option>
                            ${this.getFieldOptions()}
                        </select>
                        <select class="filter-operator filter-input" data-filter-id="${
                          filter.id
                        }">
                            <option value="=">=</option>
                            <option value="!="!=</option>
                            <option value="LIKE">contains</option>
                            <option value="NOT LIKE">not contains</option>
                            <option value=">">&gt;</option>
                            <option value="<">&lt;</option>
                            <option value=">=">&gt;=</option>
                            <option value="<=">&lt;=</option>
                            <option value="exists">exists</option>
                            <option value="not_exists">not exists</option>
                        </select>
                        <input type="text" class="filter-value filter-input" 
                               data-filter-id="${filter.id}" 
                               placeholder="Value" />
                        <button type="button" class="btn btn-sm btn-outline remove-filter-btn" 
                                data-filter-id="${filter.id}">
                            <i class="icon-trash"></i>
                        </button>
                    </div>
                </div>
            `;

      if (this.$filtersContainer.find(".no-filters-message").length) {
        this.$filtersContainer.empty();
      }

      this.$filtersContainer.append(filterHtml);
    }

    /**
     * Get field options for filter dropdowns
     */
    getFieldOptions() {
      return this.fields
        .map(
          (field) =>
            `<option value="${field.name}">${
              field.displayName || field.name
            }</option>`
        )
        .join("");
    }

    /**
     * Remove a filter
     */
    removeFilter(event) {
      const filterId = $(event.target).closest("button").data("filter-id");
      this.filters = this.filters.filter((f) => f.id !== filterId);
      $(`#${filterId}`).remove();

      if (this.filters.length === 0) {
        this.$filtersContainer.html(
          '<div class="no-filters-message">No filters added</div>'
        );
      }

      this.updateFilterCounter();
      this.updateQuery();
    }

    /**
     * Update filter counter
     */
    updateFilterCounter() {
      $("#filter-count").text(this.filters.length);
    }

    /**
     * Handle statistical operation change
     */
    onStatsOperationChange(event) {
      const operation = $(event.target).val();
      this.queryComponents.statistical = operation ? { type: operation } : null;
      this.showStatsOptions(operation);
      this.updateQuery();
    }

    /**
     * Show statistics-specific options
     */
    showStatsOptions(operation) {
      const $options = $("#stats-options");
      $options.empty();

      if (operation === "timechart") {
        $options
          .html(
            `
                    <div class="stats-option">
                        <label>Time Span:</label>
                        <select id="timechart-span" class="form-control">
                            <option value="1m">1 minute</option>
                            <option value="5m">5 minutes</option>
                            <option value="15m">15 minutes</option>
                            <option value="1h" selected>1 hour</option>
                            <option value="1d">1 day</option>
                        </select>
                    </div>
                `
          )
          .show();
      } else if (operation === "top" || operation === "rare") {
        $options
          .html(
            `
                    <div class="stats-option">
                        <label>Limit:</label>
                        <input type="number" id="top-limit" class="form-control" value="10" min="1" max="100" />
                    </div>
                `
          )
          .show();
      } else {
        $options.hide();
      }
    }

    /**
     * Update the generated query
     */
    updateQuery() {
      if (!this.currentDataModel) {
        this.$queryEditor.val(
          "Select a data model to begin building your query..."
        );
        this.$executeBtn.prop("disabled", true);
        return;
      }

      let query = `| datamodel ${this.currentDataModel}`;

      // Add field selection
      if (this.queryComponents.selectedFields.length > 0) {
        const fieldNames = this.queryComponents.selectedFields.map(
          (f) => f.name
        );
        query += ` | fields ${fieldNames.join(", ")}`;
      }

      // Add filters
      const activeFilters = this.getActiveFilters();
      if (activeFilters.length > 0) {
        const logic = $("#filter-logic").val() || "AND";
        const filterString = activeFilters
          .map((filter) => this.buildFilterString(filter))
          .join(` ${logic} `);
        query += ` | search ${filterString}`;
      }

      // Add statistical operations
      const statsOp = this.queryComponents.statistical;
      if (statsOp) {
        if (statsOp.type === "count") {
          query += " | stats count";
        } else if (statsOp.type === "timechart") {
          const span = $("#timechart-span").val() || "1h";
          query += ` | timechart span=${span} count`;
        } else if (statsOp.type === "top") {
          const limit = $("#top-limit").val() || 10;
          const field = this.queryComponents.selectedFields[0]?.name || "_time";
          query += ` | top limit=${limit} ${field}`;
        } else if (statsOp.type === "rare") {
          const limit = $("#top-limit").val() || 10;
          const field = this.queryComponents.selectedFields[0]?.name || "_time";
          query += ` | rare limit=${limit} ${field}`;
        }
      }

      // Add sorting
      const sortField = $("#sort-field").val();
      if (sortField) {
        const direction = $("#sort-direction").val() === "desc" ? "-" : "";
        query += ` | sort ${direction}${sortField}`;
      }

      // Add limit (only for non-statistical queries)
      if (!statsOp) {
        const limit = $("#result-limit").val() || 1000;
        query += ` | head ${limit}`;
      }

      this.$queryEditor.val(query);
      this.$executeBtn.prop("disabled", false);

      // Trigger validation
      if (this.options.enableValidation) {
        this.validateQuery(query);
      }

      // Trigger callback
      if (this.options.onQueryChange) {
        this.options.onQueryChange(query);
      }
    }

    /**
     * Get active filters
     */
    getActiveFilters() {
      const activeFilters = [];

      $(".filter-item").each((index, element) => {
        const $item = $(element);
        const field = $item.find(".filter-field").val();
        const operator = $item.find(".filter-operator").val();
        const value = $item.find(".filter-value").val();

        if (
          field &&
          operator &&
          (value || operator === "exists" || operator === "not_exists")
        ) {
          activeFilters.push({ field, operator, value });
        }
      });

      return activeFilters;
    }

    /**
     * Build filter string for SPL
     */
    buildFilterString(filter) {
      switch (filter.operator) {
        case "exists":
          return `isnotnull(${filter.field})`;
        case "not_exists":
          return `isnull(${filter.field})`;
        case "LIKE":
          return `${filter.field}="*${filter.value}*"`;
        case "NOT LIKE":
          return `NOT ${filter.field}="*${filter.value}*"`;
        default:
          return `${filter.field}${filter.operator}"${filter.value}"`;
      }
    }

    /**
     * Validate the generated query
     */
    validateQuery(query) {
      if (this.validationTimeout) {
        clearTimeout(this.validationTimeout);
      }

      this.validationTimeout = setTimeout(() => {
        this.performValidation(query);
      }, this.options.debounceDelay);
    }

    /**
     * Perform query validation
     */
    performValidation(query) {
      if (
        this.options.searchEngine &&
        this.options.searchEngine.validateSearchQuery
      ) {
        const validation = this.options.searchEngine.validateSearchQuery(query);
        this.displayValidationResults(validation);

        if (this.options.onValidationChange) {
          this.options.onValidationChange(validation);
        }
      }
    }

    /**
     * Display validation results
     */
    displayValidationResults(validation) {
      const $content = this.$queryValidation.find(".validation-content");
      $content.empty();

      if (validation.errors.length > 0) {
        validation.errors.forEach((error) => {
          $content.append(
            `<div class="validation-error"><i class="icon-alert-circle"></i> ${error}</div>`
          );
        });
        this.$queryValidation
          .show()
          .removeClass("validation-warning")
          .addClass("validation-error");
      } else if (validation.warnings.length > 0) {
        validation.warnings.forEach((warning) => {
          $content.append(
            `<div class="validation-warning"><i class="icon-alert-triangle"></i> ${warning}</div>`
          );
        });
        this.$queryValidation
          .show()
          .removeClass("validation-error")
          .addClass("validation-warning");
      } else {
        this.$queryValidation.hide();
      }
    }

    /**
     * Copy query to clipboard
     */
    copyQuery() {
      const query = this.$queryEditor.val();
      navigator.clipboard
        .writeText(query)
        .then(() => {
          // Show temporary feedback
          const $btn = $("#copy-query-btn");
          const originalText = $btn.html();
          $btn.html('<i class="icon-check"></i> Copied!');
          setTimeout(() => {
            $btn.html(originalText);
          }, 2000);
        })
        .catch(() => {
          // Fallback for older browsers
          this.$queryEditor.select();
          document.execCommand("copy");
        });
    }

    /**
     * Format the query for better readability
     */
    formatQuery() {
      const query = this.$queryEditor.val();
      const formatted = query.replace(/\s*\|\s*/g, "\n| ");
      this.$queryEditor.val(formatted);
    }

    /**
     * Execute the generated query
     */
    executeQuery() {
      const query = this.$queryEditor.val();
      if (query && this.options.searchEngine) {
        this.options.searchEngine
          .executeSearch("query-builder", query)
          .then((results) => {
            // Handle success - this would typically be handled by the parent component
            console.log("Query executed successfully:", results);
          })
          .catch((error) => {
            console.error("Query execution failed:", error);
            alert("Query execution failed: " + error.error);
          });
      }
    }

    /**
     * Reset the query builder
     */
    reset() {
      this.currentDataModel = null;
      this.fields = [];
      this.filters = [];
      this.queryComponents = {
        baseSearch: "",
        selectedFields: [],
        filters: [],
        statistical: null,
        sorting: [],
        limit: 1000,
      };

      this.$dataModelSelector.val("");
      this.clearFieldSelection();
      this.$filtersContainer.html(
        '<div class="no-filters-message">No filters added</div>'
      );
      $("#stats-operation").val("");
      $("#sort-field").val("");
      $("#result-limit").val("1000");
      this.$queryEditor.val(
        "Select a data model to begin building your query..."
      );
      this.$executeBtn.prop("disabled", true);
    }

    /**
     * Get the current query
     */
    getQuery() {
      return this.$queryEditor.val();
    }

    /**
     * Load a saved query configuration
     */
    loadQueryConfig(config) {
      this.reset();

      if (config.dataModel) {
        this.$dataModelSelector.val(config.dataModel).trigger("change");
      }

      if (config.selectedFields) {
        this.queryComponents.selectedFields = config.selectedFields;
        this.updateSelectedFieldsDisplay();
        this.updateFieldCounter();
      }

      if (config.filters) {
        config.filters.forEach((filter) => {
          this.addFilter();
          // Set filter values
        });
      }

      this.updateQuery();
    }

    /**
     * Get current query configuration
     */
    getQueryConfig() {
      return {
        dataModel: this.currentDataModel,
        selectedFields: this.queryComponents.selectedFields,
        filters: this.getActiveFilters(),
        statistical: this.queryComponents.statistical,
        sorting: {
          field: $("#sort-field").val(),
          direction: $("#sort-direction").val(),
        },
        limit: $("#result-limit").val(),
      };
    }

    /**
     * Destroy the query builder
     */
    destroy() {
      if (this.validationTimeout) {
        clearTimeout(this.validationTimeout);
      }

      if (this.fieldAutocomplete) {
        this.fieldAutocomplete.destroy();
      }

      this.$wrapper.off();
      this.$wrapper.remove();
    }
  }

  return QueryBuilder;
});
