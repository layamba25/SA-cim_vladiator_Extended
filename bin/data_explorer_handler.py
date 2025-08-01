#!/usr/bin/env python3
"""
SA-cim_vladiator_Extended - Data Explorer REST Handler
Version: 2.0.0
Author: hire.vladimir@gmail.com

This module provides REST API endpoints for the CIM Data Explorer functionality.
It handles data model analysis, field validation, and export operations.
"""

import json
import logging
import sys
import os
import csv
import io
from datetime import datetime

import splunk.admin as admin
import splunk.rest as rest
import splunk.entity as entity
import splunk.search as search
from splunk.appserver.mrsparkle.lib.util import make_splunkhome_path

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class DataExplorerHandler(admin.MConfigHandler):
    """
    REST Handler for CIM Data Explorer operations
    """
    
    def setup(self):
        """
        Set up the handler configuration
        """
        if self.requestedAction == admin.ACTION_LIST:
            self.supportedArgs.addOptArg('action')
            self.supportedArgs.addOptArg('datamodel')
            self.supportedArgs.addOptArg('fields')
            self.supportedArgs.addOptArg('timerange')
            self.supportedArgs.addOptArg('format')
            self.supportedArgs.addOptArg('query')
            
    def handleList(self, confInfo):
        """
        Handle GET requests to the data explorer endpoint
        """
        try:
            action = self.callerArgs.data.get('action', ['info'])[0]
            
            if action == 'list_datamodels':
                self._handle_list_datamodels(confInfo)
            elif action == 'get_datamodel_details':
                self._handle_get_datamodel_details(confInfo)
            elif action == 'analyze_fields':
                self._handle_analyze_fields(confInfo)
            elif action == 'validate_compliance':
                self._handle_validate_compliance(confInfo)
            elif action == 'export_data':
                self._handle_export_data(confInfo)
            elif action == 'search_history':
                self._handle_search_history(confInfo)
            else:
                self._handle_info(confInfo)
                
        except Exception as e:
            logger.error(f"Error in DataExplorerHandler.handleList: {str(e)}")
            confInfo['error'].append('message', str(e))
            
    def _handle_list_datamodels(self, confInfo):
        """
        List all available UBA data models
        """
        try:
            # Search for UBA data models
            search_query = '''
            | rest /services/data/models 
            | search title="UBA_*" 
            | table title, description, eai:acl.app, eai:acl.owner
            | sort title
            '''
            
            job = search.dispatch(search_query, sessionKey=self.getSessionKey())
            job.wait()
            
            results = []
            for result in job.results:
                results.append({
                    'title': str(result.get('title', '')),
                    'description': str(result.get('description', '')),
                    'app': str(result.get('eai:acl.app', '')),
                    'owner': str(result.get('eai:acl.owner', ''))
                })
            
            confInfo['datamodels'].append('results', json.dumps(results))
            confInfo['datamodels'].append('count', str(len(results)))
            
        except Exception as e:
            logger.error(f"Error listing data models: {str(e)}")
            raise
            
    def _handle_get_datamodel_details(self, confInfo):
        """
        Get detailed information about a specific data model
        """
        try:
            datamodel = self.callerArgs.data.get('datamodel', [None])[0]
            if not datamodel:
                raise ValueError("datamodel parameter is required")
                
            # Get data model details
            search_query = f'''
            | datamodel {datamodel} 
            | spath 
            | eval modelInfo=_raw 
            | table modelInfo
            '''
            
            job = search.dispatch(search_query, sessionKey=self.getSessionKey())
            job.wait()
            
            model_details = None
            for result in job.results:
                model_details = json.loads(result.get('modelInfo', '{}'))
                break
                
            if model_details:
                # Extract field information
                fields = []
                if 'objects' in model_details:
                    for obj in model_details['objects']:
                        if 'fields' in obj:
                            for field in obj['fields']:
                                field_info = {
                                    'name': field.get('fieldName', ''),
                                    'type': field.get('type', ''),
                                    'required': field.get('required', False),
                                    'multivalue': field.get('multivalue', False),
                                    'owner': field.get('owner', ''),
                                    'displayName': field.get('displayName', field.get('fieldName', '')),
                                    'description': ''
                                }
                                
                                # Extract description from comment
                                if 'comment' in field and isinstance(field['comment'], dict):
                                    field_info['description'] = field['comment'].get('description', '')
                                    field_info['expectedValues'] = field['comment'].get('expected_values', [])
                                    field_info['recommended'] = field['comment'].get('recommended', False)
                                
                                fields.append(field_info)
                
                confInfo['details'].append('modelName', datamodel)
                confInfo['details'].append('fields', json.dumps(fields))
                confInfo['details'].append('fieldCount', str(len(fields)))
                confInfo['details'].append('objectCount', str(len(model_details.get('objects', []))))
            else:
                raise ValueError(f"No details found for data model: {datamodel}")
                
        except Exception as e:
            logger.error(f"Error getting data model details: {str(e)}")
            raise
            
    def _handle_analyze_fields(self, confInfo):
        """
        Analyze field coverage and statistics for a data model
        """
        try:
            datamodel = self.callerArgs.data.get('datamodel', [None])[0]
            timerange = self.callerArgs.data.get('timerange', ['{"earliest": "-24h@h", "latest": "now"}'])[0]
            
            if not datamodel:
                raise ValueError("datamodel parameter is required")
                
            time_config = json.loads(timerange)
            earliest = time_config.get('earliest', '-24h@h')
            latest = time_config.get('latest', 'now')
            
            # Analyze field coverage
            search_query = f'''
            | datamodel {datamodel} 
            | head 10000
            | fieldsummary maxvals=15 
            | eventstats max(count) AS total 
            | eval percent_coverage=round(count/total*100, 2) 
            | table field, percent_coverage, distinct_count, total, values
            | sort - percent_coverage
            '''
            
            job = search.dispatch(search_query, 
                                earliest_time=earliest, 
                                latest_time=latest, 
                                sessionKey=self.getSessionKey())
            job.wait()
            
            results = []
            for result in job.results:
                field_analysis = {
                    'field': str(result.get('field', '')),
                    'percent_coverage': float(result.get('percent_coverage', 0)),
                    'distinct_count': int(result.get('distinct_count', 0)),
                    'total': int(result.get('total', 0)),
                    'sample_values': str(result.get('values', ''))
                }
                results.append(field_analysis)
            
            confInfo['analysis'].append('datamodel', datamodel)
            confInfo['analysis'].append('results', json.dumps(results))
            confInfo['analysis'].append('fieldCount', str(len(results)))
            confInfo['analysis'].append('timerange', timerange)
            
        except Exception as e:
            logger.error(f"Error analyzing fields: {str(e)}")
            raise
            
    def _handle_validate_compliance(self, confInfo):
        """
        Validate CIM compliance for a data model
        """
        try:
            datamodel = self.callerArgs.data.get('datamodel', [None])[0]
            
            if not datamodel:
                raise ValueError("datamodel parameter is required")
                
            # Run CIM compliance validation
            search_query = f'''
            | datamodel {datamodel} | spath 
            | spath path=objects{{}}.fields{{}} output=v 
            | spath path=objects{{}}.calculations{{}}.outputFields{{}} output=u 
            | eval w=mvappend(v,u) 
            | fields - _raw | fields modelName w
            | mvexpand w 
            | eval field=json_extract(w,"fieldName")
            | lookup cim_validator_recommended_fields field OUTPUT is_recommended 
            | eval recommended=json_extract(w,"comment.recommended")
            | eval recommended=if(is_recommended=="true" OR match(recommended, "(?i)true|1"), "true", "false")
            | rename modelName AS datamodel
            | stats values(recommended) AS recommended by datamodel, field
            | eval recommended=if(match(recommended, "true"), "true", "false")
            | lookup cim_validator_field_regex datamodel field OUTPUT validation_regex
            | eval has_validation=if(isnull(validation_regex) OR validation_regex=="", "false", "true")
            | eval compliance_status=case(
                recommended=="true" AND has_validation=="true", "fully_compliant",
                recommended=="true" AND has_validation=="false", "missing_validation",
                recommended=="false" AND has_validation=="true", "validated_optional",
                1==1, "not_validated"
            )
            '''
            
            job = search.dispatch(search_query, sessionKey=self.getSessionKey())
            job.wait()
            
            results = []
            compliance_summary = {
                'fully_compliant': 0,
                'missing_validation': 0,
                'validated_optional': 0,
                'not_validated': 0
            }
            
            for result in job.results:
                field_compliance = {
                    'field': str(result.get('field', '')),
                    'recommended': str(result.get('recommended', 'false')) == 'true',
                    'has_validation': str(result.get('has_validation', 'false')) == 'true',
                    'compliance_status': str(result.get('compliance_status', 'not_validated'))
                }
                results.append(field_compliance)
                
                # Update summary counts
                status = field_compliance['compliance_status']
                if status in compliance_summary:
                    compliance_summary[status] += 1
            
            # Calculate compliance percentage
            total_fields = len(results)
            compliant_fields = compliance_summary['fully_compliant']
            compliance_percentage = (compliant_fields / total_fields * 100) if total_fields > 0 else 0
            
            confInfo['compliance'].append('datamodel', datamodel)
            confInfo['compliance'].append('results', json.dumps(results))
            confInfo['compliance'].append('summary', json.dumps(compliance_summary))
            confInfo['compliance'].append('totalFields', str(total_fields))
            confInfo['compliance'].append('compliantFields', str(compliant_fields))
            confInfo['compliance'].append('compliancePercentage', f"{compliance_percentage:.2f}")
            
        except Exception as e:
            logger.error(f"Error validating compliance: {str(e)}")
            raise
            
    def _handle_export_data(self, confInfo):
        """
        Export data model information in various formats
        """
        try:
            datamodel = self.callerArgs.data.get('datamodel', [None])[0]
            export_format = self.callerArgs.data.get('format', ['csv'])[0]
            
            if not datamodel:
                raise ValueError("datamodel parameter is required")
                
            # Get data model details for export
            search_query = f'''
            | datamodel {datamodel} 
            | spath 
            | eval modelInfo=_raw 
            | table modelInfo
            '''
            
            job = search.dispatch(search_query, sessionKey=self.getSessionKey())
            job.wait()
            
            model_details = None
            for result in job.results:
                model_details = json.loads(result.get('modelInfo', '{}'))
                break
                
            if not model_details:
                raise ValueError(f"No data found for model: {datamodel}")
                
            # Export based on format
            if export_format == 'csv':
                export_data = self._export_to_csv(model_details)
                confInfo['export'].append('format', 'csv')
            elif export_format == 'json':
                export_data = json.dumps(model_details, indent=2)
                confInfo['export'].append('format', 'json')
            else:
                raise ValueError(f"Unsupported export format: {export_format}")
                
            confInfo['export'].append('datamodel', datamodel)
            confInfo['export'].append('data', export_data)
            confInfo['export'].append('timestamp', datetime.now().isoformat())
            
        except Exception as e:
            logger.error(f"Error exporting data: {str(e)}")
            raise
            
    def _export_to_csv(self, model_details):
        """
        Convert model details to CSV format
        """
        output = io.StringIO()
        writer = csv.writer(output)
        
        # Write header
        writer.writerow([
            'Field Name', 'Type', 'Required', 'Multivalue', 
            'Description', 'Owner', 'Expected Values'
        ])
        
        # Write field data
        if 'objects' in model_details:
            for obj in model_details['objects']:
                if 'fields' in obj:
                    for field in obj['fields']:
                        description = ''
                        expected_values = ''
                        
                        if 'comment' in field and isinstance(field['comment'], dict):
                            description = field['comment'].get('description', '')
                            expected_values = ', '.join(field['comment'].get('expected_values', []))
                        
                        writer.writerow([
                            field.get('fieldName', ''),
                            field.get('type', ''),
                            field.get('required', False),
                            field.get('multivalue', False),
                            description,
                            field.get('owner', ''),
                            expected_values
                        ])
        
        return output.getvalue()
        
    def _handle_search_history(self, confInfo):
        """
        Handle search history operations
        """
        try:
            # This would typically interact with a persistent storage
            # For now, return a placeholder response
            history = [
                {
                    'id': 1,
                    'query': '| datamodel UBA_Authentication | fieldsummary',
                    'timestamp': datetime.now().isoformat(),
                    'datamodel': 'UBA_Authentication'
                }
            ]
            
            confInfo['history'].append('searches', json.dumps(history))
            confInfo['history'].append('count', str(len(history)))
            
        except Exception as e:
            logger.error(f"Error handling search history: {str(e)}")
            raise
            
    def _handle_info(self, confInfo):
        """
        Handle info requests
        """
        confInfo['info'].append('version', '2.0.0')
        confInfo['info'].append('name', 'SA-cim_vladiator_Extended Data Explorer')
        confInfo['info'].append('description', 'CIM Data Model Explorer and Validation Tool')
        confInfo['info'].append('author', 'hire.vladimir@gmail.com')
        confInfo['info'].append('capabilities', json.dumps([
            'list_datamodels',
            'get_datamodel_details', 
            'analyze_fields',
            'validate_compliance',
            'export_data',
            'search_history'
        ]))

def init(context):
    """
    Initialize the REST handler
    """
    admin.init(DataExplorerHandler, context)
