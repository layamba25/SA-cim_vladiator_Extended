/**
 * Data Model Manager
 * Handles all data model operations including loading, parsing, and analysis
 */

define([
  "jquery",
  "underscore",
  "splunkjs/mvc",
  "splunkjs/mvc/searchmanager",
], function ($, _, mvc, SearchManager) {
  "use strict";

  class DataModelManager {
    constructor() {
      this.dataModels = [];
      this.dataModelCache = new Map();
      this.searchManager = new SearchManager({
        id: "datamodel-search-manager",
        autostart: false,
      });
    }

    /**
     * Load all available data models
     */
    async loadDataModels() {
      try {
        const searchQuery = `| rest /services/data/models | search title="UBA_*" | table title, description, eai:acl.app`;

        return new Promise((resolve, reject) => {
          this.searchManager.set("search", searchQuery);
          this.searchManager.startSearch();

          this.searchManager.on("search:done", () => {
            this.searchManager.data("results").on("data", (data) => {
              if (data && data.results) {
                this.dataModels = data.results;
                resolve(this.dataModels);
              } else {
                reject("No data models found");
              }
            });
          });

          this.searchManager.on("search:error", (message) => {
            reject(message);
          });
        });
      } catch (error) {
        console.error("Error loading data models:", error);
        throw error;
      }
    }

    /**
     * Get detailed information about a specific data model
     */
    async getDataModelDetails(modelName) {
      if (this.dataModelCache.has(modelName)) {
        return this.dataModelCache.get(modelName);
      }

      try {
        const searchQuery = `| datamodel ${modelName} | spath | eval modelInfo=_raw | table modelInfo`;

        return new Promise((resolve, reject) => {
          const detailSearchManager = new SearchManager({
            id: `datamodel-detail-${modelName}`,
            search: searchQuery,
            autostart: true,
          });

          detailSearchManager.on("search:done", () => {
            detailSearchManager.data("results").on("data", (data) => {
              if (data && data.results && data.results.length > 0) {
                const modelDetails = JSON.parse(data.results[0].modelInfo);
                this.dataModelCache.set(modelName, modelDetails);
                resolve(modelDetails);
              } else {
                reject(`No details found for model: ${modelName}`);
              }
            });
          });

          detailSearchManager.on("search:error", (message) => {
            reject(message);
          });
        });
      } catch (error) {
        console.error(
          `Error loading data model details for ${modelName}:`,
          error
        );
        throw error;
      }
    }

    /**
     * Get fields for a specific data model
     */
    async getDataModelFields(modelName) {
      try {
        const modelDetails = await this.getDataModelDetails(modelName);
        const fields = [];

        if (modelDetails.objects && modelDetails.objects.length > 0) {
          modelDetails.objects.forEach((object) => {
            if (object.fields) {
              object.fields.forEach((field) => {
                fields.push({
                  name: field.fieldName,
                  type: field.type,
                  required: field.required || false,
                  multivalue: field.multivalue || false,
                  description: field.comment ? field.comment.description : "",
                  recommendedValues: field.comment
                    ? field.comment.expected_values
                    : [],
                  owner: field.owner,
                  displayName: field.displayName || field.fieldName,
                });
              });
            }

            // Include calculated fields
            if (object.calculations) {
              object.calculations.forEach((calc) => {
                if (calc.outputFields) {
                  calc.outputFields.forEach((field) => {
                    fields.push({
                      name: field.fieldName,
                      type: field.type,
                      required: false,
                      multivalue: false,
                      description: "Calculated field",
                      recommendedValues: [],
                      owner: calc.calculationID,
                      displayName: field.displayName || field.fieldName,
                      isCalculated: true,
                    });
                  });
                }
              });
            }
          });
        }

        return fields;
      } catch (error) {
        console.error(
          `Error getting fields for data model ${modelName}:`,
          error
        );
        throw error;
      }
    }

    /**
     * Get recommended fields for CIM compliance
     */
    getRecommendedFields(modelName) {
      const searchQuery = `| inputlookup cim_validator_recommended_fields.csv | where match(field, "${modelName}") | table field, is_recommended`;

      return new Promise((resolve, reject) => {
        const recommendedSearchManager = new SearchManager({
          id: `recommended-fields-${modelName}`,
          search: searchQuery,
          autostart: true,
        });

        recommendedSearchManager.on("search:done", () => {
          recommendedSearchManager.data("results").on("data", (data) => {
            if (data && data.results) {
              resolve(data.results);
            } else {
              resolve([]);
            }
          });
        });

        recommendedSearchManager.on("search:error", (message) => {
          reject(message);
        });
      });
    }

    /**
     * Analyze field coverage for a data model
     */
    async analyzeFieldCoverage(
      modelName,
      timeRange = { earliest: "-24h@h", latest: "now" }
    ) {
      try {
        const searchQuery = `
                    | datamodel ${modelName} 
                    | head 10000
                    | fieldsummary maxvals=15 
                    | eventstats max(count) AS total 
                    | eval percent_coverage=round(count/total*100, 2) 
                    | table field, percent_coverage, distinct_count, total, values
                    | sort - percent_coverage
                `;

        return new Promise((resolve, reject) => {
          const coverageSearchManager = new SearchManager({
            id: `field-coverage-${modelName}`,
            search: searchQuery,
            earliest_time: timeRange.earliest,
            latest_time: timeRange.latest,
            autostart: true,
          });

          coverageSearchManager.on("search:done", () => {
            coverageSearchManager.data("results").on("data", (data) => {
              if (data && data.results) {
                resolve(data.results);
              } else {
                resolve([]);
              }
            });
          });

          coverageSearchManager.on("search:error", (message) => {
            reject(message);
          });
        });
      } catch (error) {
        console.error(
          `Error analyzing field coverage for ${modelName}:`,
          error
        );
        throw error;
      }
    }

    /**
     * Get field validation regex patterns
     */
    getFieldValidationPatterns() {
      const searchQuery = `| inputlookup cim_validator_field_regex.csv | table datamodel, field, validation_regex`;

      return new Promise((resolve, reject) => {
        const validationSearchManager = new SearchManager({
          id: "field-validation-patterns",
          search: searchQuery,
          autostart: true,
        });

        validationSearchManager.on("search:done", () => {
          validationSearchManager.data("results").on("data", (data) => {
            if (data && data.results) {
              resolve(data.results);
            } else {
              resolve([]);
            }
          });
        });

        validationSearchManager.on("search:error", (message) => {
          reject(message);
        });
      });
    }

    /**
     * Export data model information
     */
    exportDataModelInfo(modelName, format = "json") {
      return this.getDataModelDetails(modelName).then((details) => {
        if (format === "json") {
          return JSON.stringify(details, null, 2);
        } else if (format === "csv") {
          return this.convertToCSV(details);
        } else {
          throw new Error("Unsupported export format");
        }
      });
    }

    /**
     * Convert data model details to CSV format
     */
    convertToCSV(details) {
      let csv = "Field Name,Type,Required,Multivalue,Description,Owner\n";

      if (details.objects) {
        details.objects.forEach((object) => {
          if (object.fields) {
            object.fields.forEach((field) => {
              const row = [
                field.fieldName,
                field.type,
                field.required || false,
                field.multivalue || false,
                field.comment && field.comment.description
                  ? field.comment.description.replace(/,/g, ";")
                  : "",
                field.owner,
              ].join(",");
              csv += row + "\n";
            });
          }
        });
      }

      return csv;
    }

    /**
     * Get all data models
     */
    getAllDataModels() {
      return this.dataModels;
    }

    /**
     * Search data models by name or description
     */
    searchDataModels(query) {
      const lowerQuery = query.toLowerCase();
      return this.dataModels.filter(
        (model) =>
          model.title.toLowerCase().includes(lowerQuery) ||
          (model.description &&
            model.description.toLowerCase().includes(lowerQuery))
      );
    }
  }

  return DataModelManager;
});
