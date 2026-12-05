package com.example.data.api.graphql

import com.squareup.moshi.Json
import com.squareup.moshi.JsonClass

@JsonClass(generateAdapter = true)
data class GraphQlContinentFilter(
    @Json(name = "eq") val eq: String
)

@JsonClass(generateAdapter = true)
data class GraphQlCountryFilterInput(
    @Json(name = "continent") val continent: GraphQlContinentFilter? = null
)

@JsonClass(generateAdapter = true)
data class GraphQlCountriesVariables(
    @Json(name = "filter") val filter: GraphQlCountryFilterInput? = null
)

@JsonClass(generateAdapter = true)
data class GraphQlCountriesRequest(
    @Json(name = "query") val query: String,
    @Json(name = "variables") val variables: GraphQlCountriesVariables? = null
)

@JsonClass(generateAdapter = true)
data class GraphQlCountryDetailVariables(
    @Json(name = "code") val code: String
)

@JsonClass(generateAdapter = true)
data class GraphQlCountryDetailRequest(
    @Json(name = "query") val query: String,
    @Json(name = "variables") val variables: GraphQlCountryDetailVariables
)

@JsonClass(generateAdapter = true)
data class GraphQlError(
    @Json(name = "message") val message: String = ""
)

@JsonClass(generateAdapter = true)
data class GraphQlCountriesData(
    @Json(name = "countries") val countries: List<GraphQlCountry> = emptyList()
)

@JsonClass(generateAdapter = true)
data class GraphQlCountriesResponse(
    @Json(name = "data") val data: GraphQlCountriesData? = null,
    @Json(name = "errors") val errors: List<GraphQlError>? = null
)

@JsonClass(generateAdapter = true)
data class GraphQlCountryDetailData(
    @Json(name = "country") val country: GraphQlCountry? = null
)

@JsonClass(generateAdapter = true)
data class GraphQlCountryDetailResponse(
    @Json(name = "data") val data: GraphQlCountryDetailData? = null,
    @Json(name = "errors") val errors: List<GraphQlError>? = null
)

@JsonClass(generateAdapter = true)
data class GraphQlCountry(
    @Json(name = "code") val code: String = "",
    @Json(name = "name") val name: String = "",
    @Json(name = "native") val nativeName: String? = null,
    @Json(name = "emoji") val emoji: String = "",
    @Json(name = "capital") val capital: String? = null,
    @Json(name = "currency") val currency: String? = null,
    @Json(name = "phone") val phone: String? = null,
    @Json(name = "continent") val continent: GraphQlContinent? = null,
    @Json(name = "languages") val languages: List<GraphQlLanguage> = emptyList(),
    @Json(name = "states") val states: List<GraphQlState> = emptyList()
)

@JsonClass(generateAdapter = true)
data class GraphQlContinent(
    @Json(name = "code") val code: String = "",
    @Json(name = "name") val name: String = ""
)

@JsonClass(generateAdapter = true)
data class GraphQlLanguage(
    @Json(name = "code") val code: String? = null,
    @Json(name = "name") val name: String = ""
)

@JsonClass(generateAdapter = true)
data class GraphQlState(
    @Json(name = "code") val code: String? = null,
    @Json(name = "name") val name: String = ""
)

data class IeltsDestinationMeta(
    val minAcademicBand: Double,
    val visaCategory: String,
    val topUniversities: List<String>,
    val postStudyWork: String
)

data class StudyDestinationItem(
    val country: GraphQlCountry,
    val ieltsMeta: IeltsDestinationMeta
)

data class GraphQlExecutionMetadata(
    val endpointUrl: String,
    val queryString: String,
    val variablesJson: String,
    val latencyMs: Long,
    val isLiveNetwork: Boolean,
    val rawPayloadPreview: String
)
