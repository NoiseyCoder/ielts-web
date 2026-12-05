package com.example.ui.center

import android.content.Context
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.R
import com.example.data.api.LocationMediaUtils
import com.example.data.api.ResolvedAreaLocation
import com.example.data.api.RetrofitClient
import com.example.data.models.CenterBooking
import com.example.data.models.CenterRatingSummary
import com.example.data.models.PartnerCenter
import com.example.data.models.PartnerSlot
import com.example.data.repository.CommunityRepository
import com.example.data.repository.FirestoreRepository
import com.example.data.repository.UserPreferencesRepository
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.UUID

sealed class PaymentUiState {
    object Idle : PaymentUiState()
    data class PaymentGatewayActive(
        val center: PartnerCenter,
        val slot: PartnerSlot,
        val studentName: String,
        val studentPhone: String,
        val tranId: String
    ) : PaymentUiState()
    object ProcessingBooking : PaymentUiState()
    data class PaymentFailed(val reason: String) : PaymentUiState()
    data class BookingSuccess(val booking: CenterBooking) : PaymentUiState()
}

data class CenterLocatorUiState(
    val isLoading: Boolean = false,
    val isGeocoding: Boolean = false,
    val useOsmMapFallback: Boolean = false,
    val geocodedFocusLatLng: Pair<Double, Double>? = null,
    val geocodedLocationLabel: String? = null,
    val geocodeSourceNote: String? = null,
    val centerDistancesKm: Map<String, Double> = emptyMap(),
    val allCenters: List<PartnerCenter> = emptyList(),
    val filteredCenters: List<PartnerCenter> = emptyList(),
    val selectedCity: String = "All Cities",
    val searchQuery: String = "",
    val selectedCenter: PartnerCenter? = null,
    val currentCenterRatings: CenterRatingSummary = CenterRatingSummary(),
    val isSubmittingRating: Boolean = false,
    val ratingFeedbackMessage: String? = null,
    val userBookings: List<CenterBooking> = emptyList(),
    val paymentUiState: PaymentUiState = PaymentUiState.Idle,
    val errorMessage: String? = null
)

class CenterLocatorViewModel(
    private val firestoreRepository: FirestoreRepository,
    private val userPreferencesRepository: UserPreferencesRepository,
    private val communityRepository: CommunityRepository,
    private val currentUserId: String
) : ViewModel() {

    private val _uiState = MutableStateFlow(CenterLocatorUiState())
    val uiState: StateFlow<CenterLocatorUiState> = _uiState.asStateFlow()
    private var centerRatingsJob: Job? = null

    init {
        loadData()
    }

    fun loadData() {
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isLoading = true,
                    errorMessage = null
                )
            }
            try {
                val centers = firestoreRepository.getPartnerCenters()
                val bookings = firestoreRepository.getUserCenterBookings(currentUserId)
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        allCenters = centers,
                        filteredCenters = centers,
                        userBookings = bookings
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        errorMessage = e.message ?: "Failed to load partner centers"
                    )
                }
            }
        }
    }

    fun toggleMapProvider() {
        _uiState.update { it.copy(useOsmMapFallback = !it.useOsmMapFallback) }
    }

    fun setUseOsmMapFallback(useOsm: Boolean) {
        _uiState.update { it.copy(useOsmMapFallback = useOsm) }
    }

    fun onSearchQueryChanged(query: String) {
        _uiState.update { state ->
            val filtered = if (query.isBlank()) {
                if (state.selectedCity == "All Cities") state.allCenters
                else state.allCenters.filter { it.city.equals(state.selectedCity, ignoreCase = true) }
            } else {
                state.allCenters.filter { center ->
                    center.name.contains(query, ignoreCase = true) ||
                        center.address.contains(query, ignoreCase = true) ||
                        center.city.contains(query, ignoreCase = true)
                }
            }
            state.copy(
                searchQuery = query,
                filteredCenters = filtered,
                errorMessage = null
            )
        }
    }

    fun geocodeAreaAndSortCenters(context: Context, areaQuery: String = _uiState.value.searchQuery) {
        val trimmed = areaQuery.trim()
        if (trimmed.isEmpty()) {
            clearGeocodeFocus()
            return
        }

        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isGeocoding = true,
                    errorMessage = null,
                    geocodeSourceNote = null
                )
            }

            var resolvedLocation: ResolvedAreaLocation? = null
            val queryWithCountry = if ("bangladesh" in trimmed.lowercase()) trimmed else "$trimmed, Bangladesh"
            val mapboxToken = runCatching { context.getString(R.string.mapbox_access_token).trim() }.getOrDefault("")

            // 1. Primary: Mapbox Geocoding v6 REST API with public pk.* token
            if (mapboxToken.isNotEmpty()) {
                try {
                    val response = RetrofitClient.mapboxGeocodingApi.forwardGeocode(
                        query = queryWithCountry,
                        country = "BD",
                        limit = 3,
                        accessToken = mapboxToken
                    )
                    val firstFeature = response.features.firstOrNull()
                    val coords = firstFeature?.geometry?.coordinates
                    val propCoords = firstFeature?.properties?.coordinates
                    val lng = coords?.getOrNull(0) ?: propCoords?.longitude
                    val lat = coords?.getOrNull(1) ?: propCoords?.latitude
                    if (firstFeature != null && lat != null && lng != null && (lat != 0.0 || lng != 0.0)) {
                        val label = firstFeature.properties?.fullAddress?.ifBlank {
                            firstFeature.properties.placeFormatted.ifBlank { firstFeature.properties.name }
                        } ?: trimmed
                        resolvedLocation = ResolvedAreaLocation(
                            lat = lat,
                            lng = lng,
                            label = label,
                            source = "Mapbox Geocoding"
                        )
                    }
                } catch (e: Exception) {
                    Log.w("CenterLocatorVM", "Mapbox Geocoding fallback triggered: ${e.message}")
                }
            }

            // 2. Fallback: OpenStreetMap Nominatim Geocoding API
            if (resolvedLocation == null) {
                try {
                    val nominatimResults = RetrofitClient.nominatimApi.searchLocation(
                        query = queryWithCountry
                    ).ifEmpty {
                        RetrofitClient.nominatimApi.searchLocation(query = trimmed)
                    }
                    val first = nominatimResults.firstOrNull()
                    val lat = first?.lat?.toDoubleOrNull()
                    val lng = first?.lon?.toDoubleOrNull()
                    if (first != null && lat != null && lng != null) {
                        resolvedLocation = ResolvedAreaLocation(
                            lat = lat,
                            lng = lng,
                            label = first.displayName,
                            source = "OpenStreetMap Nominatim"
                        )
                    }
                } catch (e: Exception) {
                    Log.w("CenterLocatorVM", "Nominatim fallback failed: ${e.message}")
                }
            }

            // 3. Tertiary offline-resilient fallback via Bangladesh Hub Directory
            if (resolvedLocation == null) {
                resolvedLocation = LocationMediaUtils.lookupKnownBangladeshArea(trimmed)
            }

            if (resolvedLocation != null) {
                val distances = _uiState.value.allCenters.associate { center ->
                    center.id to LocationMediaUtils.haversineDistanceKm(
                        resolvedLocation.lat,
                        resolvedLocation.lng,
                        center.latitude,
                        center.longitude
                    )
                }
                val sortedCenters = _uiState.value.allCenters.sortedBy { distances[it.id] ?: Double.MAX_VALUE }
                _uiState.update {
                    it.copy(
                        isGeocoding = false,
                        geocodedFocusLatLng = resolvedLocation.lat to resolvedLocation.lng,
                        geocodedLocationLabel = resolvedLocation.label,
                        geocodeSourceNote = "Located via ${resolvedLocation.source}",
                        centerDistancesKm = distances,
                        selectedCity = "All Cities",
                        filteredCenters = sortedCenters,
                        selectedCenter = sortedCenters.firstOrNull(),
                        errorMessage = null
                    )
                }
            } else {
                _uiState.update {
                    it.copy(
                        isGeocoding = false,
                        errorMessage = "Could not locate \"$trimmed\". Try a neighborhood or city name (e.g., Banani, Dhanmondi, Mirpur, Chattogram)."
                    )
                }
            }
        }
    }

    fun clearGeocodeFocus() {
        _uiState.update { state ->
            state.copy(
                geocodedFocusLatLng = null,
                geocodedLocationLabel = null,
                geocodeSourceNote = null,
                centerDistancesKm = emptyMap(),
                errorMessage = null,
                filteredCenters = if (state.selectedCity == "All Cities") state.allCenters
                else state.allCenters.filter { it.city.equals(state.selectedCity, ignoreCase = true) }
            )
        }
    }

    fun clearError() {
        _uiState.update { it.copy(errorMessage = null) }
    }

    fun onCitySelected(city: String) {
        _uiState.update { state ->
            val filtered = if (city == "All Cities") {
                if (state.searchQuery.isBlank() || state.geocodedFocusLatLng != null) state.allCenters
                else state.allCenters.filter { center ->
                    center.name.contains(state.searchQuery, ignoreCase = true) ||
                        center.address.contains(state.searchQuery, ignoreCase = true)
                }
            } else {
                state.allCenters.filter { center ->
                    center.city.equals(city, ignoreCase = true) &&
                        (state.searchQuery.isBlank() || state.geocodedFocusLatLng != null || center.name.contains(state.searchQuery, ignoreCase = true) || center.address.contains(state.searchQuery, ignoreCase = true))
                }
            }
            val sorted = if (state.centerDistancesKm.isNotEmpty()) {
                filtered.sortedBy { state.centerDistancesKm[it.id] ?: Double.MAX_VALUE }
            } else {
                filtered
            }
            state.copy(selectedCity = city, filteredCenters = sorted)
        }
    }

    fun selectCenter(center: PartnerCenter?) {
        _uiState.update {
            it.copy(
                selectedCenter = center,
                currentCenterRatings = CenterRatingSummary(),
                ratingFeedbackMessage = null
            )
        }
        centerRatingsJob?.cancel()
        if (center != null) {
            centerRatingsJob = viewModelScope.launch {
                communityRepository.observeCenterRatings(center.id, currentUserId).collect { summary ->
                    _uiState.update { it.copy(currentCenterRatings = summary) }
                }
            }
        }
    }

    fun submitCenterRating(centerId: String, stars: Int, reviewText: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmittingRating = true, ratingFeedbackMessage = null) }
            val profile = userPreferencesRepository.userProfileFlow.first()
            val authorName = if (profile.username.isNotBlank()) {
                "@${profile.username}"
            } else {
                profile.displayName.ifBlank { profile.phone.ifBlank { "IELTS Student" } }
            }
            val result = communityRepository.submitCenterRating(
                centerId = centerId,
                stars = stars,
                reviewText = reviewText,
                authorName = authorName
            )
            result.fold(
                onSuccess = {
                    _uiState.update {
                        it.copy(
                            isSubmittingRating = false,
                            ratingFeedbackMessage = "Saved your $stars-star review ✓"
                        )
                    }
                },
                onFailure = { err ->
                    _uiState.update {
                        it.copy(
                            isSubmittingRating = false,
                            ratingFeedbackMessage = err.localizedMessage ?: "Failed to submit rating."
                        )
                    }
                }
            )
        }
    }

    fun clearRatingFeedback() {
        _uiState.update { it.copy(ratingFeedbackMessage = null) }
    }

    fun initiateSSLCommerzPayment(
        center: PartnerCenter,
        slot: PartnerSlot,
        studentName: String,
        studentPhone: String
    ) {
        val tranId = "SSLC_TXN_${System.currentTimeMillis()}"
        _uiState.update {
            it.copy(
                paymentUiState = PaymentUiState.PaymentGatewayActive(
                    center = center,
                    slot = slot,
                    studentName = studentName,
                    studentPhone = studentPhone,
                    tranId = tranId
                )
            )
        }
    }

    fun handleSSLCommerzPaymentSuccess(
        center: PartnerCenter,
        slot: PartnerSlot,
        studentName: String,
        studentPhone: String,
        tranId: String
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(paymentUiState = PaymentUiState.ProcessingBooking) }

            val profile = userPreferencesRepository.userProfileFlow.first()
            val userId = currentUserId

            val booking = CenterBooking(
                bookingId = "BOOK_${UUID.randomUUID().toString().take(8).uppercase()}",
                userId = userId,
                userName = studentName.ifEmpty { "Practice Student" },
                userPhone = studentPhone.ifEmpty { profile.phone.ifEmpty { "+8801700000000" } },
                centerId = center.id,
                centerName = center.name,
                centerAddress = center.address,
                slotId = slot.slotId,
                slotDate = slot.date,
                slotTime = slot.time,
                slotTitle = slot.title,
                slotType = slot.slotType,
                priceBdt = slot.priceBdt,
                paymentStatus = "SUCCESS",
                paymentTranId = tranId,
                bookingStatus = "CONFIRMED",
                createdAtMillis = System.currentTimeMillis()
            )

            // Execute atomic Firestore transaction to decrement seatsRemaining and record booking
            val result = firestoreRepository.bookCenterSlotAtomic(booking)
            result.fold(
                onSuccess = { confirmedBooking ->
                    val updatedBookings = firestoreRepository.getUserCenterBookings(currentUserId)
                    val refreshedCenters = firestoreRepository.getPartnerCenters()
                    _uiState.update { state ->
                        state.copy(
                            allCenters = refreshedCenters,
                            filteredCenters = if (state.selectedCity == "All Cities") refreshedCenters else refreshedCenters.filter { it.city.equals(state.selectedCity, ignoreCase = true) },
                            userBookings = updatedBookings,
                            selectedCenter = refreshedCenters.find { it.id == center.id } ?: state.selectedCenter,
                            paymentUiState = PaymentUiState.BookingSuccess(confirmedBooking)
                        )
                    }
                },
                onFailure = { error ->
                    _uiState.update {
                        it.copy(
                            paymentUiState = PaymentUiState.PaymentFailed(
                                error.message ?: "Booking failed after payment. Please contact support with Transaction ID: $tranId"
                            )
                        )
                    }
                }
            )
        }
    }

    fun handleSSLCommerzPaymentFailure(reason: String) {
        _uiState.update {
            it.copy(paymentUiState = PaymentUiState.PaymentFailed(reason))
        }
    }

    fun resetPaymentState() {
        _uiState.update { it.copy(paymentUiState = PaymentUiState.Idle) }
    }
}
