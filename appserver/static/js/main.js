/**
 * SA-cim_vladiator_Extended - Data Explorer Main Entry Point
 * Version: 2.0.0
 * Author: hire.vladimir@gmail.com
 *
 * This is the main entry point for the CIM Data Explorer functionality.
 * It initializes all components and manages the overall application state.
 */

define([
  "jquery",
  "underscore",
  "backbone",
  "splunkjs/mvc",
  "splunkjs/mvc/searchmanager",
  "splunkjs/mvc/savedsearchmanager",
  "splunkjs/mvc/postprocessmanager",
  "splunkjs/mvc/simplexml/ready!",
  "./modules/DataModelManager",
  "./modules/SearchEngine",
  "./modules/VisualizationRenderer",
  "./components/SearchInterface",
], function (
  $,
  _,
  Backbone,
  mvc,
  SearchManager,
  SavedSearchManager,
  PostProcessManager,
  Ready,
  DataModelManager,
  SearchEngine,
  VisualizationRenderer,
  SearchInterface
) {
  "use strict";

  /**
   * Main Data Explorer Application Class
   */
  class DataExplorerApp {
    constructor() {
      this.dataModelManager = new DataModelManager();
      this.searchEngine = new SearchEngine();
      this.visualizationRenderer = new VisualizationRenderer();
      this.searchInterface = null; // Will be initialized after DOM is ready
      this.currentDataModel = null;
      this.searchResults = null;

      this.initializeComponents();
      this.bindEvents();
    }

    /**
     * Initialize all application components
     */
    initializeComponents() {
      console.log(
        "SA-cim_vladiator_Extended: Initializing Data Explorer components..."
      );

      // Initialize data model manager
      this.dataModelManager
        .loadDataModels()
        .then((models) => {
          console.log(`Loaded ${models.length} data models`);
          this.renderDataModelSelector(models);
        })
        .catch((error) => {
          console.error("Failed to load data models:", error);
          this.showError("Failed to load data models");
        });

      // Initialize search interface
      this.initializeSearchInterface();

      // Initialize enhanced search interface
      this.initializeEnhancedSearchInterface();

      // Initialize visualization components
      this.initializeVisualizationComponents();
    }

    /**
     * Initialize the search interface
     */
    initializeSearchInterface() {
      // Create search manager for the main search
      this.mainSearchManager = new SearchManager({
        id: "data-explorer-main-search",
        autostart: false,
        cache: true,
      });

      // Create search manager for field analysis
      this.fieldAnalysisSearchManager = new SearchManager({
        id: "field-analysis-search",
        autostart: false,
        cache: true,
      });

      // Bind search events
      this.mainSearchManager.on(
        "search:done",
        this.onSearchComplete.bind(this)
      );
      this.mainSearchManager.on("search:error", this.onSearchError.bind(this));
    }

    /**
     * Initialize the enhanced search interface with advanced components
     */
    initializeEnhancedSearchInterface() {
      // Wait for DOM to be fully ready before initializing SearchInterface
      $(document).ready(() => {
        if ($("#search-interface-container").length > 0) {
          this.searchInterface = new SearchInterface({
            containerId: "search-interface-container",
            dataModelManager: this.dataModelManager,
            searchEngine: this.searchEngine,
            onSearchExecute: this.onSearchExecute.bind(this),
            onQueryChange: this.onQueryChange.bind(this),
            enableAdvancedMode: true,
            enableQueryBuilder: true,
            enableSyntaxHighlighter: true,
            defaultMode: "builder",
          });

          console.log("Enhanced Search Interface initialized");
        } else {
          console.warn(
            "Search interface container not found - using basic interface"
          );
        }
      });
    }

    /**
     * Handle search execution from enhanced interface
     */
    onSearchExecute(query) {
      console.log("Executing search from enhanced interface:", query);
      this.executeSearch(query);
    }

    /**
     * Handle query changes from enhanced interface
     */
    onQueryChange(query) {
      console.log("Query changed in enhanced interface:", query);
      // Could implement live preview or validation here
    }
    initializeVisualizationComponents() {
      // Initialize D3.js visualizations
      this.visualizationRenderer.initialize();

      // Set up chart containers
      this.setupChartContainers();
    }

    /**
     * Bind application events
     */
    bindEvents() {
      // Data model selection
      $(document).on(
        "change",
        "#data-model-selector",
        this.onDataModelChange.bind(this)
      );

      // Search execution
      $(document).on(
        "click",
        "#execute-search-btn",
        this.onExecuteSearch.bind(this)
      );

      // Field selection
      $(document).on(
        "change",
        ".field-checkbox",
        this.onFieldSelectionChange.bind(this)
      );

      // Export functionality
      $(document).on(
        "click",
        "#export-results-btn",
        this.onExportResults.bind(this)
      );
    }

    /**
     * Handle data model selection change
     */
    onDataModelChange(event) {
      const selectedModel = $(event.target).val();
      console.log(`Data model changed to: ${selectedModel}`);

      this.currentDataModel = selectedModel;
      this.loadDataModelFields(selectedModel);
    }

    /**
     * Load fields for the selected data model
     */
    loadDataModelFields(modelName) {
      this.dataModelManager
        .getDataModelFields(modelName)
        .then((fields) => {
          this.renderFieldSelector(fields);
          this.analyzeFieldCoverage(modelName, fields);
        })
        .catch((error) => {
          console.error("Failed to load data model fields:", error);
          this.showError("Failed to load data model fields");
        });
    }

    /**
     * Handle search execution
     */
    onExecuteSearch(event) {
      const searchQuery = this.buildSearchQuery();
      console.log(`Executing search: ${searchQuery}`);

      this.mainSearchManager.set("search", searchQuery);
      this.mainSearchManager.startSearch();

      this.showLoadingIndicator();
    }

    /**
     * Build search query based on current selections
     */
    buildSearchQuery() {
      const baseQuery = `| datamodel ${this.currentDataModel}`;
      const selectedFields = this.getSelectedFields();
      const timeRange = this.getSelectedTimeRange();

      let query = baseQuery;

      if (selectedFields.length > 0) {
        query += ` | fields ${selectedFields.join(", ")}`;
      }

      query += ` | head 1000`;

      return query;
    }

    /**
     * Get currently selected fields
     */
    getSelectedFields() {
      const selectedFields = [];
      $(".field-checkbox:checked").each(function () {
        selectedFields.push($(this).val());
      });
      return selectedFields;
    }

    /**
     * Get selected time range
     */
    getSelectedTimeRange() {
      return {
        earliest: $("#time-range-earliest").val() || "-24h@h",
        latest: $("#time-range-latest").val() || "now",
      };
    }

    /**
     * Handle search completion
     */
    onSearchComplete() {
      this.hideLoadingIndicator();

      this.mainSearchManager.data("results").on("data", (data) => {
        this.searchResults = data;
        this.renderSearchResults(data);
        this.updateVisualizationData(data);
      });
    }

    /**
     * Handle search errors
     */
    onSearchError(message) {
      this.hideLoadingIndicator();
      console.error("Search error:", message);
      this.showError(`Search failed: ${message}`);
    }

    /**
     * Render search results
     */
    renderSearchResults(data) {
      const resultsContainer = $("#search-results-container");

      if (data && data.results && data.results.length > 0) {
        const tableHtml = this.generateResultsTable(data.results);
        resultsContainer.html(tableHtml);
      } else {
        resultsContainer.html(
          '<div class="alert alert-info">No results found</div>'
        );
      }
    }

    /**
     * Generate HTML table for search results
     */
    generateResultsTable(results) {
      let html = '<table class="table table-striped table-hover">';

      // Generate header
      if (results.length > 0) {
        html += "<thead><tr>";
        Object.keys(results[0]).forEach((field) => {
          html += `<th>${field}</th>`;
        });
        html += "</tr></thead>";

        // Generate rows
        html += "<tbody>";
        results.forEach((row) => {
          html += "<tr>";
          Object.values(row).forEach((value) => {
            html += `<td>${value || ""}</td>`;
          });
          html += "</tr>";
        });
        html += "</tbody>";
      }

      html += "</table>";
      return html;
    }

    /**
     * Show loading indicator
     */
    showLoadingIndicator() {
      $("#loading-indicator").show();
      $("#execute-search-btn").prop("disabled", true);
    }

    /**
     * Hide loading indicator
     */
    hideLoadingIndicator() {
      $("#loading-indicator").hide();
      $("#execute-search-btn").prop("disabled", false);
    }

    /**
     * Show error message
     */
    showError(message) {
      const alertHtml = `<div class="alert alert-danger alert-dismissible">
                <button type="button" class="close" data-dismiss="alert">&times;</button>
                ${message}
            </div>`;
      $("#error-container").html(alertHtml);
    }

    /**
     * Clear error messages
     */
    clearErrors() {
      $("#error-container").empty();
    }
  }

  // Initialize the Data Explorer when the document is ready
  $(document).ready(function () {
    window.dataExplorerApp = new DataExplorerApp();
    console.log(
      "SA-cim_vladiator_Extended Data Explorer initialized successfully"
    );
  });

  // Export for other modules to use
  return DataExplorerApp;
});
