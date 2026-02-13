{{/*
Expand the name of the chart.
*/}}
{{- define "woocommerce.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a default fully qualified app name.
*/}}
{{- define "woocommerce.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "woocommerce.labels" -}}
helm.sh/chart: {{ include "woocommerce.name" . }}
app.kubernetes.io/name: {{ include "woocommerce.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
kubecommerce.io/store-id: {{ .Values.storeId | default .Release.Name | quote }}
{{- end }}

{{/*
Selector labels
*/}}
{{- define "woocommerce.selectorLabels" -}}
app.kubernetes.io/name: {{ include "woocommerce.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/*
WordPress selector labels
*/}}
{{- define "woocommerce.wordpress.selectorLabels" -}}
app.kubernetes.io/name: {{ include "woocommerce.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/component: wordpress
{{- end }}

{{/*
MariaDB selector labels
*/}}
{{- define "woocommerce.mariadb.selectorLabels" -}}
app.kubernetes.io/name: {{ include "woocommerce.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/component: mariadb
{{- end }}

{{/*
Secret name for DB credentials
*/}}
{{- define "woocommerce.secretName" -}}
{{- if .Values.mariadb.existingSecret }}
{{- .Values.mariadb.existingSecret }}
{{- else }}
{{- include "woocommerce.fullname" . }}-db-secret
{{- end }}
{{- end }}

{{/*
WordPress secret name
*/}}
{{- define "woocommerce.wpSecretName" -}}
{{- if .Values.wordpress.existingSecret }}
{{- .Values.wordpress.existingSecret }}
{{- else }}
{{- include "woocommerce.fullname" . }}-wp-secret
{{- end }}
{{- end }}

{{/*
MariaDB service name
*/}}
{{- define "woocommerce.mariadb.serviceName" -}}
{{- include "woocommerce.fullname" . }}-mariadb
{{- end }}
