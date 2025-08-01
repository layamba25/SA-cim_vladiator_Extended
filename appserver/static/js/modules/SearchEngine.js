/**
 * Search Engine
 * Handles all search operations, query building, and result processing
 */

define([
  "jquery",
  "underscore",
  "splunkjs/mvc",
  "splunkjs/mvc/searchmanager",
  "splunkjs/mvc/savedsearchmanager",
], function ($, _, mvc, SearchManager, SavedSearchManager) {
  "use strict";

  class SearchEngine {
    constructor() {
      this.searchManagers = new Map();
      this.searchHistory = [];
      this.searchTemplates = this.initializeSearchTemplates();
    }

    /**
     * Initialize predefined search templates
     */
    initializeSearchTemplates() {
      return {
        basicDataModel: {
          name: "Basic Data Model Search",
          template: "| datamodel {modelName} | head {limit}",
          params: ["modelName", "limit"],
        },
        fieldAnalysis: {
          name: "Field Analysis",
          template:
            "| datamodel {modelName} | fieldsummary maxvals={maxvals} | eventstats max(count) AS total | eval percent_coverage=round(count/total*100, 2) | table field, percent_coverage, distinct_count, total, values",
          params: ["modelName", "maxvals"],
        },
        complianceCheck: {
          name: "CIM Compliance Check",
          template: `| datamodel {modelName} | spath 
                    | spath path=objects{}.fields{} output=v 
                    | spath path=objects{}.calculations{}.outputFields{} output=u 
                    | eval w=mvappend(v,u) 
                    | fields - _raw | fields modelName w
                    | mvexpand w 
                    | eval field=json_extract(w,"fieldName")
                    | lookup cim_validator_recommended_fields field OUTPUT is_recommended 
                    | eval recommended=json_extract(w,"comment.recommended"), recommended=if(is_recommended=="true" OR match(recommended, "(?i)true|1"), "true", "false")
                    | rename modelName AS datamodel
                    | stats values(recommended) AS recommended by datamodel, field`,
          params: ["modelName"],
        },
        dataModelComparison: {
          name: "Data Model Comparison",
          template:
            '| datamodel {modelName1} | append [| datamodel {modelName2}] | fieldsummary | eval model=if(isnull(model), "{modelName1}", "{modelName2}") | chart count by field, model',
          params: ["modelName1", "modelName2"],
        },
        timeseriesAnalysis: {
          name: "Time Series Analysis",
          template:
            "| datamodel {modelName} | timechart span={span} count by {groupBy}",
          params: ["modelName", "span", "groupBy"],
        },
        topValues: {
          name: "Top Values Analysis",
          template:
            "| datamodel {modelName} | top limit={limit} {field} | eval percentage=round(percent, 2)",
          params: ["modelName", "field", "limit"],
        },
        fieldValidation: {
          name: "Field Validation",
          template: `| datamodel {modelName} | head {limit}
                    | fieldsummary maxvals=15 
                    | eventstats max(count) AS total 
                    | eval percent_coverage=round(count/total*100, 2) 
                    | table field, percent_coverage, distinct_count, total, values
                    | lookup cim_validator_field_regex datamodel field OUTPUT validation_regex 
                    | eval validation_status=case(
                        isnull(validation_regex) OR validation_regex=="", "No validation pattern",
                        percent_coverage < 50, "Low coverage",
                        1==1, "Valid"
                    )`,
          params: ["modelName", "limit"],
        },
      };
    }

    /**
     * Execute a search with the given query and options
     */
    executeSearch(searchId, query, options = {}) {
      return new Promise((resolve, reject) => {
        try {
          // Default options
          const defaultOptions = {
            earliest_time: "-24h@h",
            latest_time: "now",
            autostart: true,
            cache: true,
          };

          const searchOptions = { ...defaultOptions, ...options };

          // Create or get existing search manager
          let searchManager;
          if (this.searchManagers.has(searchId)) {
            searchManager = this.searchManagers.get(searchId);
            searchManager.set(searchOptions);
          } else {
            searchManager = new SearchManager({
              id: searchId,
              search: query,
              ...searchOptions,
            });
            this.searchManagers.set(searchId, searchManager);
          }

          // Update the search query
          searchManager.set("search", query);

          // Handle search completion
          searchManager.on("search:done", () => {
            searchManager.data("results").on("data", (data) => {
              this.addToSearchHistory(query, searchOptions);
              resolve({
                searchId: searchId,
                query: query,
                results: data.results || [],
                fields: data.fields || [],
                messages: data.messages || [],
                total: data.results ? data.results.length : 0,
              });
            });
          });

          // Handle search errors
          searchManager.on("search:error", (message) => {
            console.error(`Search error for ${searchId}:`, message);
            reject({
              searchId: searchId,
              query: query,
              error: message,
            });
          });

          // Handle search failure
          searchManager.on("search:fail", (state) => {
            console.error(`Search failed for ${searchId}:`, state);
            reject({
              searchId: searchId,
              query: query,
              error: "Search failed",
              state: state,
            });
          });
        } catch (error) {
          console.error(`Error executing search ${searchId}:`, error);
          reject({
            searchId: searchId,
            query: query,
            error: error.message,
          });
        }
      });
    }

    /**
     * Build a search query from a template
     */
    buildSearchFromTemplate(templateName, params = {}) {
      const template = this.searchTemplates[templateName];
      if (!template) {
        throw new Error(`Unknown search template: ${templateName}`);
      }

      let query = template.template;

      // Replace parameters in the template
      template.params.forEach((param) => {
        if (params[param] !== undefined) {
          const placeholder = new RegExp(`\\{${param}\\}`, "g");
          query = query.replace(placeholder, params[param]);
        } else {
          console.warn(
            `Missing parameter ${param} for template ${templateName}`
          );
        }
      });

      return query;
    }

    /**
     * Execute a search from a template
     */
    executeTemplateSearch(templateName, params = {}, options = {}) {
      const query = this.buildSearchFromTemplate(templateName, params);
      const searchId = `template-${templateName}-${Date.now()}`;
      return this.executeSearch(searchId, query, options);
    }

    /**
     * Build a custom search query based on user selections
     */
    buildCustomSearch(config) {
      const {
        dataModel,
        fields = [],
        filters = [],
        timeRange = { earliest: "-24h@h", latest: "now" },
        limit = 1000,
        sort = [],
        groupBy = null,
        statistical = null,
      } = config;

      if (!dataModel) {
        throw new Error("Data model is required for building search");
      }

      let query = `| datamodel ${dataModel}`;

      // Add field selection
      if (fields.length > 0) {
        query += ` | fields ${fields.join(", ")}`;
      }

      // Add filters
      if (filters.length > 0) {
        const filterString = filters
          .map((filter) => {
            if (filter.operator === "equals") {
              return `${filter.field}="${filter.value}"`;
            } else if (filter.operator === "contains") {
              return `${filter.field}="*${filter.value}*"`;
            } else if (filter.operator === "not_equals") {
              return `${filter.field}!="${filter.value}"`;
            } else if (filter.operator === "exists") {
              return `isnotnull(${filter.field})`;
            } else if (filter.operator === "not_exists") {
              return `isnull(${filter.field})`;
            }
            return `${filter.field}=${filter.value}`;
          })
          .join(" AND ");

        query += ` | search ${filterString}`;
      }

      // Add statistical operations
      if (statistical) {
        if (statistical.type === "count") {
          query += ` | stats count`;
          if (groupBy) {
            query += ` by ${groupBy}`;
          }
        } else if (statistical.type === "timechart") {
          const span = statistical.span || "1h";
          query += ` | timechart span=${span} count`;
          if (groupBy) {
            query += ` by ${groupBy}`;
          }
        } else if (statistical.type === "top") {
          const topLimit = statistical.limit || 10;
          query += ` | top limit=${topLimit} ${groupBy}`;
        }
      }

      // Add sorting
      if (sort.length > 0) {
        const sortString = sort
          .map((s) => `${s.desc ? "-" : "+"}${s.field}`)
          .join(", ");
        query += ` | sort ${sortString}`;
      }

      // Add limit
      if (!statistical) {
        query += ` | head ${limit}`;
      }

      return query;
    }

    /**
     * Execute a custom search
     */
    executeCustomSearch(config, searchId = null) {
      const query = this.buildCustomSearch(config);
      const id = searchId || `custom-search-${Date.now()}`;

      const options = {
        earliest_time: config.timeRange?.earliest || "-24h@h",
        latest_time: config.timeRange?.latest || "now",
      };

      return this.executeSearch(id, query, options);
    }

    /**
     * Cancel a running search
     */
    cancelSearch(searchId) {
      if (this.searchManagers.has(searchId)) {
        const searchManager = this.searchManagers.get(searchId);
        searchManager.cancel();
        return true;
      }
      return false;
    }

    /**
     * Get search status
     */
    getSearchStatus(searchId) {
      if (this.searchManagers.has(searchId)) {
        const searchManager = this.searchManagers.get(searchId);
        return {
          searchId: searchId,
          isDone: searchManager.get("isDone"),
          isRunning: searchManager.get("isRunning"),
          isFailed: searchManager.get("isFailed"),
          progress: searchManager.get("progress") || 0,
        };
      }
      return null;
    }

    /**
     * Add search to history
     */
    addToSearchHistory(query, options) {
      const historyEntry = {
        query: query,
        options: options,
        timestamp: new Date().toISOString(),
        id: Date.now(),
      };

      this.searchHistory.unshift(historyEntry);

      // Keep only last 50 searches
      if (this.searchHistory.length > 50) {
        this.searchHistory = this.searchHistory.slice(0, 50);
      }
    }

    /**
     * Get search history
     */
    getSearchHistory() {
      return this.searchHistory;
    }

    /**
     * Clear search history
     */
    clearSearchHistory() {
      this.searchHistory = [];
    }

    /**
     * Export search results to CSV
     */
    exportToCsv(results, filename = "search_results.csv") {
      if (!results || !results.length) {
        throw new Error("No results to export");
      }

      const headers = Object.keys(results[0]);
      let csv = headers.join(",") + "\n";

      results.forEach((row) => {
        const values = headers.map((header) => {
          const value = row[header] || "";
          // Escape commas and quotes
          return `"${value.toString().replace(/"/g, '""')}"`;
        });
        csv += values.join(",") + "\n";
      });

      // Create download link
      const blob = new Blob([csv], { type: "text/csv" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      window.URL.revokeObjectURL(url);
    }

    /**
     * Get available search templates
     */
    getSearchTemplates() {
      return Object.keys(this.searchTemplates).map((key) => ({
        name: key,
        displayName: this.searchTemplates[key].name,
        params: this.searchTemplates[key].params,
      }));
    }

    /**
     * Validate search query syntax
     */
    validateSearchQuery(query) {
      // Basic validation rules
      const validationRules = [
        {
          test: /^\s*\|/,
          message: "Search query should start with a pipe (|)",
        },
        {
          test: /datamodel\s+\w+/,
          message: "Query should include a datamodel command",
          required: true,
        },
      ];

      const errors = [];
      const warnings = [];

      validationRules.forEach((rule) => {
        if (rule.required && !rule.test.test(query)) {
          errors.push(rule.message);
        } else if (!rule.required && !rule.test.test(query)) {
          warnings.push(rule.message);
        }
      });

      return {
        isValid: errors.length === 0,
        errors: errors,
        warnings: warnings,
      };
    }

    /**
     * Get search suggestions based on data model
     */
    getSearchSuggestions(dataModel) {
      return [
        `| datamodel ${dataModel} | head 100`,
        `| datamodel ${dataModel} | fieldsummary`,
        `| datamodel ${dataModel} | stats count by sourcetype`,
        `| datamodel ${dataModel} | timechart span=1h count`,
        `| datamodel ${dataModel} | top limit=10 user`,
      ];
    }
  }

  return SearchEngine;
});
