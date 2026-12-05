package com.example.ui.destinations

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.api.graphql.GraphQlCountry
import com.example.data.api.graphql.GraphQlExecutionMetadata
import com.example.data.api.graphql.StudyDestinationGraphQlService
import com.example.data.api.graphql.StudyDestinationItem
import com.example.data.repository.UserPreferencesRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class ContinentOption(val code: String, val label: String)

data class StudyDestinationsUiState(
    val isLoading: Boolean = false,
    val allItems: List<StudyDestinationItem> = emptyList(),
    val filteredItems: List<StudyDestinationItem> = emptyList(),
    val selectedContinentCode: String = "ALL",
    val searchQuery: String = "",
    val selectedBandFilter: String = "All Bands",
    val userTargetBand: Double = 7.0,
    val executionMetadata: GraphQlExecutionMetadata? = null,
    val selectedCountryItem: StudyDestinationItem? = null,
    val isLoadingDetail: Boolean = false,
    val detailedCountry: GraphQlCountry? = null,
    val detailMetadata: GraphQlExecutionMetadata? = null,
    val errorMessage: String? = null
)

class StudyDestinationsViewModel(
    private val userPreferencesRepository: UserPreferencesRepository,
    private val graphQlService: StudyDestinationGraphQlService = StudyDestinationGraphQlService()
) : ViewModel() {

    val continentOptions = listOf(
        ContinentOption("ALL", "All Regions"),
        ContinentOption("EU", "Europe"),
        ContinentOption("NA", "North America"),
        ContinentOption("OC", "Oceania"),
        ContinentOption("AS", "Asia")
    )

    val bandFilterOptions = listOf(
        "All Bands",
        "Eligible Now",
        "Band 5.5+",
        "Band 6.0+",
        "Band 6.5+"
    )

    private val _uiState = MutableStateFlow(StudyDestinationsUiState())
    val uiState: StateFlow<StudyDestinationsUiState> = _uiState.asStateFlow()

    init {
        loadDestinations("ALL")
    }

    fun loadDestinations(continentCode: String = _uiState.value.selectedContinentCode) {
        viewModelScope.launch {
            val targetBand = runCatching { userPreferencesRepository.userProfileFlow.first().targetBand }
                .getOrDefault(7.0)
            _uiState.update {
                it.copy(
                    isLoading = true,
                    selectedContinentCode = continentCode,
                    userTargetBand = targetBand,
                    errorMessage = null
                )
            }
            try {
                val result = graphQlService.fetchStudyDestinations(continentCode)
                _uiState.update { state ->
                    val filtered = applyFilters(
                        items = result.items,
                        query = state.searchQuery,
                        bandFilter = state.selectedBandFilter,
                        userTargetBand = targetBand
                    )
                    state.copy(
                        isLoading = false,
                        allItems = result.items,
                        filteredItems = filtered,
                        executionMetadata = result.metadata
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        errorMessage = e.message ?: "GraphQL request failed"
                    )
                }
            }
        }
    }

    fun onContinentSelected(continentCode: String) {
        if (continentCode != _uiState.value.selectedContinentCode) {
            loadDestinations(continentCode)
        }
    }

    fun onSearchQueryChanged(query: String) {
        _uiState.update { state ->
            state.copy(
                searchQuery = query,
                filteredItems = applyFilters(
                    items = state.allItems,
                    query = query,
                    bandFilter = state.selectedBandFilter,
                    userTargetBand = state.userTargetBand
                )
            )
        }
    }

    fun onBandFilterSelected(bandFilter: String) {
        _uiState.update { state ->
            state.copy(
                selectedBandFilter = bandFilter,
                filteredItems = applyFilters(
                    items = state.allItems,
                    query = state.searchQuery,
                    bandFilter = bandFilter,
                    userTargetBand = state.userTargetBand
                )
            )
        }
    }

    fun openCountryDetail(item: StudyDestinationItem) {
        _uiState.update {
            it.copy(
                selectedCountryItem = item,
                isLoadingDetail = true,
                detailedCountry = null,
                detailMetadata = null
            )
        }
        viewModelScope.launch {
            val result = graphQlService.fetchCountryDetail(item.country.code)
            _uiState.update {
                it.copy(
                    isLoadingDetail = false,
                    detailedCountry = result.country,
                    detailMetadata = result.metadata
                )
            }
        }
    }

    fun closeCountryDetail() {
        _uiState.update {
            it.copy(
                selectedCountryItem = null,
                detailedCountry = null,
                detailMetadata = null,
                isLoadingDetail = false
            )
        }
    }

    private fun applyFilters(
        items: List<StudyDestinationItem>,
        query: String,
        bandFilter: String,
        userTargetBand: Double
    ): List<StudyDestinationItem> {
        return items.filter { item ->
            val matchesQuery = query.isBlank() ||
                item.country.name.contains(query, ignoreCase = true) ||
                (item.country.capital?.contains(query, ignoreCase = true) == true) ||
                item.country.code.contains(query, ignoreCase = true) ||
                item.ieltsMeta.topUniversities.any { it.contains(query, ignoreCase = true) }

            val req = item.ieltsMeta.minAcademicBand
            val matchesBand = when (bandFilter) {
                "Eligible Now" -> userTargetBand >= req
                "Band 5.5+" -> req <= 5.5
                "Band 6.0+" -> req <= 6.0
                "Band 6.5+" -> req <= 6.5
                else -> true
            }
            matchesQuery && matchesBand
        }
    }
}
