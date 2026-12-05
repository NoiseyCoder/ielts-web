package com.example.ui.resources

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.api.models.IeltsBookDoc
import com.example.data.repository.IeltsResourceRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlin.math.ceil
import kotlin.math.max

sealed interface ResourceUiState {
    object Loading : ResourceUiState
    data class Success(
        val books: List<IeltsBookDoc>,
        val totalCount: Int,
        val currentPage: Int,
        val totalPages: Int,
        val pageSize: Int
    ) : ResourceUiState
    data class Error(val message: String) : ResourceUiState
}

class IeltsResourceViewModel(
    private val repository: IeltsResourceRepository = IeltsResourceRepository()
) : ViewModel() {

    // Text box filters
    private val _searchQuery = MutableStateFlow("ielts")
    val searchQuery: StateFlow<String> = _searchQuery.asStateFlow()

    private val _authorFilter = MutableStateFlow("")
    val authorFilter: StateFlow<String> = _authorFilter.asStateFlow()

    private val _yearFilter = MutableStateFlow("")
    val yearFilter: StateFlow<String> = _yearFilter.asStateFlow()

    // Dropdown filters
    val moduleOptions = listOf(
        "All Modules",
        "Academic Reading",
        "Academic Writing",
        "General Training",
        "Listening Audio Guides",
        "Speaking Vocab"
    )
    private val _selectedModule = MutableStateFlow(moduleOptions[0])
    val selectedModule: StateFlow<String> = _selectedModule.asStateFlow()

    val levelOptions = listOf(
        "All Target Bands",
        "Band 6.0 - 6.5 (Foundation)",
        "Band 7.0 - 7.5 (Advanced)",
        "Band 8.0 - 9.0 (Mastery)"
    )
    private val _selectedLevel = MutableStateFlow(levelOptions[0])
    val selectedLevel: StateFlow<String> = _selectedLevel.asStateFlow()

    val sortOptions = listOf(
        "Relevance",
        "Newest Published",
        "Oldest Published",
        "Most Editions"
    )
    private val _selectedSort = MutableStateFlow(sortOptions[0])
    val selectedSort: StateFlow<String> = _selectedSort.asStateFlow()

    val pageSizeOptions = listOf(5, 10, 20)
    private val _selectedPageSize = MutableStateFlow(10)
    val selectedPageSize: StateFlow<Int> = _selectedPageSize.asStateFlow()

    // Pagination state
    private val _currentPage = MutableStateFlow(1)
    val currentPage: StateFlow<Int> = _currentPage.asStateFlow()

    private val _uiState = MutableStateFlow<ResourceUiState>(ResourceUiState.Loading)
    val uiState: StateFlow<ResourceUiState> = _uiState.asStateFlow()

    init {
        fetchResources()
    }

    fun onSearchQueryChanged(newQuery: String) {
        _searchQuery.value = newQuery
    }

    fun onAuthorFilterChanged(newAuthor: String) {
        _authorFilter.value = newAuthor
    }

    fun onYearFilterChanged(newYear: String) {
        _yearFilter.value = newYear
    }

    fun onModuleSelected(module: String) {
        _selectedModule.value = module
        _currentPage.value = 1
        fetchResources()
    }

    fun onLevelSelected(level: String) {
        _selectedLevel.value = level
        _currentPage.value = 1
        fetchResources()
    }

    fun onSortSelected(sort: String) {
        _selectedSort.value = sort
        _currentPage.value = 1
        fetchResources()
    }

    fun onPageSizeSelected(size: Int) {
        _selectedPageSize.value = size
        _currentPage.value = 1
        fetchResources()
    }

    fun onSearchClicked() {
        _currentPage.value = 1
        fetchResources()
    }

    fun onNextPage() {
        val currentState = _uiState.value
        if (currentState is ResourceUiState.Success) {
            if (_currentPage.value < currentState.totalPages) {
                _currentPage.value += 1
                fetchResources()
            }
        }
    }

    fun onPreviousPage() {
        if (_currentPage.value > 1) {
            _currentPage.value -= 1
            fetchResources()
        }
    }

    fun onPageSelected(page: Int) {
        val currentState = _uiState.value
        if (currentState is ResourceUiState.Success) {
            if (page in 1..currentState.totalPages && page != _currentPage.value) {
                _currentPage.value = page
                fetchResources()
            }
        }
    }

    fun onResetFilters() {
        _searchQuery.value = "ielts"
        _authorFilter.value = ""
        _yearFilter.value = ""
        _selectedModule.value = moduleOptions[0]
        _selectedLevel.value = levelOptions[0]
        _selectedSort.value = sortOptions[0]
        _selectedPageSize.value = 10
        _currentPage.value = 1
        fetchResources()
    }

    fun fetchResources() {
        _uiState.value = ResourceUiState.Loading
        viewModelScope.launch {
            val query = _searchQuery.value
            val author = _authorFilter.value
            val year = _yearFilter.value
            val module = _selectedModule.value
            val page = _currentPage.value
            val limit = _selectedPageSize.value
            val sort = _selectedSort.value

            val result = repository.searchResources(
                query = query,
                author = author,
                year = year,
                moduleCategory = module,
                page = page,
                limit = limit,
                sort = sort
            )

            result.fold(
                onSuccess = { response ->
                    val totalCount = response.numFound
                    val totalPages = max(1, ceil(totalCount.toDouble() / limit).toInt())
                    _uiState.value = ResourceUiState.Success(
                        books = response.docs,
                        totalCount = totalCount,
                        currentPage = page,
                        totalPages = totalPages,
                        pageSize = limit
                    )
                },
                onFailure = { error ->
                    _uiState.value = ResourceUiState.Error(error.localizedMessage ?: "Failed to load resources")
                }
            )
        }
    }
}
