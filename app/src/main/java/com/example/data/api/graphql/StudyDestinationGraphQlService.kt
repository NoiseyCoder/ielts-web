package com.example.data.api.graphql

import android.util.Log
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

data class StudyDestinationsFetchResult(
    val items: List<StudyDestinationItem>,
    val metadata: GraphQlExecutionMetadata
)

data class CountryDetailFetchResult(
    val country: GraphQlCountry,
    val metadata: GraphQlExecutionMetadata
)

class StudyDestinationGraphQlService {

    companion object {
        const val GRAPHQL_ENDPOINT = "https://countries.trevorblades.com/graphql"

        const val QUERY_COUNTRIES = """
query GetStudyDestinations(${'$'}filter: CountryFilterInput) {
  countries(filter: ${'$'}filter) {
    code
    name
    emoji
    capital
    currency
    continent {
      code
      name
    }
    languages {
      code
      name
    }
  }
}
"""

        const val QUERY_COUNTRY_DETAIL = """
query GetCountryDetails(${'$'}code: ID!) {
  country(code: ${'$'}code) {
    code
    name
    native
    emoji
    capital
    currency
    phone
    continent {
      code
      name
    }
    languages {
      code
      name
    }
    states {
      code
      name
    }
  }
}
"""
    }

    private val moshi: Moshi = Moshi.Builder()
        .addLast(KotlinJsonAdapterFactory())
        .build()

    private val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .build()

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private val destinationMetaByCode = mapOf(
        "GB" to IeltsDestinationMeta(
            minAcademicBand = 6.5,
            visaCategory = "UK Student Route (UKVI)",
            topUniversities = listOf("University of Oxford", "Imperial College London", "UCL"),
            postStudyWork = "2-year Graduate Route"
        ),
        "AU" to IeltsDestinationMeta(
            minAcademicBand = 6.5,
            visaCategory = "Subclass 500 Student Visa",
            topUniversities = listOf("University of Melbourne", "UNSW Sydney", "ANU"),
            postStudyWork = "2–4 years Temporary Graduate"
        ),
        "CA" to IeltsDestinationMeta(
            minAcademicBand = 6.5,
            visaCategory = "Study Permit / SDS Stream",
            topUniversities = listOf("University of Toronto", "UBC", "McGill University"),
            postStudyWork = "Up to 3 years PGWP"
        ),
        "US" to IeltsDestinationMeta(
            minAcademicBand = 6.5,
            visaCategory = "F-1 Academic Student Visa",
            topUniversities = listOf("MIT", "Stanford University", "UT Austin"),
            postStudyWork = "12–36 months OPT / STEM OPT"
        ),
        "DE" to IeltsDestinationMeta(
            minAcademicBand = 6.0,
            visaCategory = "German National Student Visa",
            topUniversities = listOf("TU Munich", "RWTH Aachen", "Heidelberg University"),
            postStudyWork = "18 months Job Seeker Permit"
        ),
        "IE" to IeltsDestinationMeta(
            minAcademicBand = 6.5,
            visaCategory = "Stamp 2 Student Permission",
            topUniversities = listOf("Trinity College Dublin", "UCD", "University of Galway"),
            postStudyWork = "2 years Third Level Graduate"
        ),
        "NZ" to IeltsDestinationMeta(
            minAcademicBand = 6.0,
            visaCategory = "Fee Paying Student Visa",
            topUniversities = listOf("University of Auckland", "University of Otago", "Victoria University"),
            postStudyWork = "Up to 3 years Post-Study Work"
        ),
        "NL" to IeltsDestinationMeta(
            minAcademicBand = 6.5,
            visaCategory = "MVV Residence Permit (Study)",
            topUniversities = listOf("TU Delft", "University of Amsterdam", "Erasmus University"),
            postStudyWork = "1 year Orientation Year (Zoekjaar)"
        ),
        "MY" to IeltsDestinationMeta(
            minAcademicBand = 5.5,
            visaCategory = "EMGS Student Pass",
            topUniversities = listOf("Universiti Malaya", "Monash Malaysia", "Taylor's University"),
            postStudyWork = "12 months Graduate Pass"
        ),
        "JP" to IeltsDestinationMeta(
            minAcademicBand = 6.0,
            visaCategory = "COE Student Visa (English Track)",
            topUniversities = listOf("University of Tokyo", "Kyoto University", "Waseda University"),
            postStudyWork = "Designated Activities Job Hunting"
        ),
        "SE" to IeltsDestinationMeta(
            minAcademicBand = 6.5,
            visaCategory = "Swedish Residence Permit for Studies",
            topUniversities = listOf("KTH Royal Institute", "Lund University", "Uppsala University"),
            postStudyWork = "12 months Job Seeking Permit"
        ),
        "FI" to IeltsDestinationMeta(
            minAcademicBand = 6.0,
            visaCategory = "Finnish Student Residence Permit",
            topUniversities = listOf("University of Helsinki", "Aalto University", "Tampere University"),
            postStudyWork = "2 years Post-Study Permit"
        ),
        "SG" to IeltsDestinationMeta(
            minAcademicBand = 6.5,
            visaCategory = "ICA Student's Pass",
            topUniversities = listOf("NUS", "NTU Singapore", "SMU"),
            postStudyWork = "1 year Long-Term Visit Pass"
        ),
        "FR" to IeltsDestinationMeta(
            minAcademicBand = 6.0,
            visaCategory = "VLS-TS Long Stay Student Visa",
            topUniversities = listOf("Sorbonne University", "Sciences Po", "Institut Polytechnique"),
            postStudyWork = "1–2 years APS Residence Permit"
        ),
        "KR" to IeltsDestinationMeta(
            minAcademicBand = 5.5,
            visaCategory = "D-2 Study Visa",
            topUniversities = listOf("KAIST", "Seoul National University", "Yonsei University"),
            postStudyWork = "D-10 Job Seeker Visa"
        )
    )

    suspend fun fetchStudyDestinations(continentCode: String?): StudyDestinationsFetchResult =
        withContext(Dispatchers.IO) {
            val cleanQuery = QUERY_COUNTRIES.trim()
            val variables = if (!continentCode.isNullOrBlank() && continentCode != "ALL") {
                GraphQlCountriesVariables(
                    filter = GraphQlCountryFilterInput(
                        continent = GraphQlContinentFilter(eq = continentCode)
                    )
                )
            } else {
                null
            }

            val reqObj = GraphQlCountriesRequest(query = cleanQuery, variables = variables)
            val reqAdapter = moshi.adapter(GraphQlCountriesRequest::class.java)
            val varsAdapter = moshi.adapter(GraphQlCountriesVariables::class.java)
            val respAdapter = moshi.adapter(GraphQlCountriesResponse::class.java)

            val requestJson = reqAdapter.toJson(reqObj)
            val variablesJson = if (variables != null) varsAdapter.toJson(variables) else "{}"
            val startTime = System.currentTimeMillis()

            try {
                val request = Request.Builder()
                    .url(GRAPHQL_ENDPOINT)
                    .post(requestJson.toRequestBody(jsonMediaType))
                    .header("Accept", "application/json")
                    .build()

                client.newCall(request).execute().use { response ->
                    val latency = System.currentTimeMillis() - startTime
                    val bodyStr = response.body?.string().orEmpty()
                    if (!response.isSuccessful) {
                        throw IllegalStateException("HTTP ${response.code}")
                    }
                    val parsed = respAdapter.fromJson(bodyStr)
                    val countries = parsed?.data?.countries.orEmpty()

                    // Prioritize top IELTS study destinations first, then include popular regional options
                    val prioritized = countries
                        .filter { destinationMetaByCode.containsKey(it.code) }
                        .sortedBy { c ->
                            destinationMetaByCode.keys.indexOf(c.code)
                        }
                    val others = countries
                        .filter { !destinationMetaByCode.containsKey(it.code) && !it.capital.isNullOrBlank() }
                        .take(12)

                    val mapped = (prioritized + others).map { country ->
                        StudyDestinationItem(
                            country = country,
                            ieltsMeta = metaForCountry(country)
                        )
                    }

                    StudyDestinationsFetchResult(
                        items = mapped,
                        metadata = GraphQlExecutionMetadata(
                            endpointUrl = GRAPHQL_ENDPOINT,
                            queryString = cleanQuery,
                            variablesJson = variablesJson,
                            latencyMs = latency,
                            isLiveNetwork = true,
                            rawPayloadPreview = bodyStr.take(650)
                        )
                    )
                }
            } catch (e: Exception) {
                Log.w("StudyDestinationGQL", "Falling back to offline curated GraphQL snapshot: ${e.message}")
                val latency = System.currentTimeMillis() - startTime
                val fallbackCountries = fallbackCountries(continentCode)
                StudyDestinationsFetchResult(
                    items = fallbackCountries.map { StudyDestinationItem(it, metaForCountry(it)) },
                    metadata = GraphQlExecutionMetadata(
                        endpointUrl = GRAPHQL_ENDPOINT,
                        queryString = cleanQuery,
                        variablesJson = variablesJson,
                        latencyMs = latency,
                        isLiveNetwork = false,
                        rawPayloadPreview = """{"data":{"countries":[...${fallbackCountries.size} offline cached records...]}}"""
                    )
                )
            }
        }

    suspend fun fetchCountryDetail(countryCode: String): CountryDetailFetchResult =
        withContext(Dispatchers.IO) {
            val cleanQuery = QUERY_COUNTRY_DETAIL.trim()
            val vars = GraphQlCountryDetailVariables(code = countryCode)
            val reqObj = GraphQlCountryDetailRequest(query = cleanQuery, variables = vars)

            val reqAdapter = moshi.adapter(GraphQlCountryDetailRequest::class.java)
            val varsAdapter = moshi.adapter(GraphQlCountryDetailVariables::class.java)
            val respAdapter = moshi.adapter(GraphQlCountryDetailResponse::class.java)

            val requestJson = reqAdapter.toJson(reqObj)
            val variablesJson = varsAdapter.toJson(vars)
            val startTime = System.currentTimeMillis()

            try {
                val request = Request.Builder()
                    .url(GRAPHQL_ENDPOINT)
                    .post(requestJson.toRequestBody(jsonMediaType))
                    .header("Accept", "application/json")
                    .build()

                client.newCall(request).execute().use { response ->
                    val latency = System.currentTimeMillis() - startTime
                    val bodyStr = response.body?.string().orEmpty()
                    if (!response.isSuccessful) throw IllegalStateException("HTTP ${response.code}")
                    val parsed = respAdapter.fromJson(bodyStr)
                    val country = parsed?.data?.country
                        ?: throw IllegalStateException("Empty country detail payload")

                    CountryDetailFetchResult(
                        country = country,
                        metadata = GraphQlExecutionMetadata(
                            endpointUrl = GRAPHQL_ENDPOINT,
                            queryString = cleanQuery,
                            variablesJson = variablesJson,
                            latencyMs = latency,
                            isLiveNetwork = true,
                            rawPayloadPreview = bodyStr.take(650)
                        )
                    )
                }
            } catch (e: Exception) {
                Log.w("StudyDestinationGQL", "Country detail offline fallback for $countryCode: ${e.message}")
                val latency = System.currentTimeMillis() - startTime
                val fallback = fallbackCountries(null).find { it.code == countryCode }
                    ?: GraphQlCountry(code = countryCode, name = countryCode)
                CountryDetailFetchResult(
                    country = fallback,
                    metadata = GraphQlExecutionMetadata(
                        endpointUrl = GRAPHQL_ENDPOINT,
                        queryString = cleanQuery,
                        variablesJson = variablesJson,
                        latencyMs = latency,
                        isLiveNetwork = false,
                        rawPayloadPreview = """{"data":{"country":{"code":"${fallback.code}","name":"${fallback.name}"}}}"""
                    )
                )
            }
        }

    private fun metaForCountry(country: GraphQlCountry): IeltsDestinationMeta {
        return destinationMetaByCode[country.code] ?: IeltsDestinationMeta(
            minAcademicBand = 6.0,
            visaCategory = "International Student Permit",
            topUniversities = listOf("National Research University", "State Institute of Technology"),
            postStudyWork = "Check Embassy Guidelines"
        )
    }

    private fun fallbackCountries(continentCode: String?): List<GraphQlCountry> {
        val all = listOf(
            GraphQlCountry(
                code = "GB",
                name = "United Kingdom",
                nativeName = "United Kingdom",
                emoji = "🇬🇧",
                capital = "London",
                currency = "GBP",
                phone = "44",
                continent = GraphQlContinent("EU", "Europe"),
                languages = listOf(GraphQlLanguage("en", "English")),
                states = listOf(GraphQlState("ENG", "England"), GraphQlState("SCT", "Scotland"), GraphQlState("WLS", "Wales"))
            ),
            GraphQlCountry(
                code = "AU",
                name = "Australia",
                nativeName = "Australia",
                emoji = "🇦🇺",
                capital = "Canberra",
                currency = "AUD",
                phone = "61",
                continent = GraphQlContinent("OC", "Oceania"),
                languages = listOf(GraphQlLanguage("en", "English")),
                states = listOf(GraphQlState("NSW", "New South Wales"), GraphQlState("VIC", "Victoria"), GraphQlState("QLD", "Queensland"))
            ),
            GraphQlCountry(
                code = "CA",
                name = "Canada",
                nativeName = "Canada",
                emoji = "🇨🇦",
                capital = "Ottawa",
                currency = "CAD",
                phone = "1",
                continent = GraphQlContinent("NA", "North America"),
                languages = listOf(GraphQlLanguage("en", "English"), GraphQlLanguage("fr", "French")),
                states = listOf(GraphQlState("ON", "Ontario"), GraphQlState("BC", "British Columbia"), GraphQlState("QC", "Quebec"))
            ),
            GraphQlCountry(
                code = "US",
                name = "United States",
                nativeName = "United States",
                emoji = "🇺🇸",
                capital = "Washington D.C.",
                currency = "USD",
                phone = "1",
                continent = GraphQlContinent("NA", "North America"),
                languages = listOf(GraphQlLanguage("en", "English")),
                states = listOf(GraphQlState("CA", "California"), GraphQlState("MA", "Massachusetts"), GraphQlState("NY", "New York"))
            ),
            GraphQlCountry(
                code = "DE",
                name = "Germany",
                nativeName = "Deutschland",
                emoji = "🇩🇪",
                capital = "Berlin",
                currency = "EUR",
                phone = "49",
                continent = GraphQlContinent("EU", "Europe"),
                languages = listOf(GraphQlLanguage("de", "German")),
                states = listOf(GraphQlState("BY", "Bavaria"), GraphQlState("BE", "Berlin"), GraphQlState("NW", "North Rhine-Westphalia"))
            ),
            GraphQlCountry(
                code = "MY",
                name = "Malaysia",
                nativeName = "Malaysia",
                emoji = "🇲🇾",
                capital = "Kuala Lumpur",
                currency = "MYR",
                phone = "60",
                continent = GraphQlContinent("AS", "Asia"),
                languages = listOf(GraphQlLanguage("ms", "Malay"), GraphQlLanguage("en", "English")),
                states = listOf(GraphQlState("KUL", "Kuala Lumpur"), GraphQlState("SGR", "Selangor"))
            )
        )

        return if (continentCode.isNullOrBlank() || continentCode == "ALL") all
        else all.filter { it.continent?.code == continentCode }
    }
}
