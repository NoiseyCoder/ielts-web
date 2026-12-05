package com.example.ui.center

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.StarBorder
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.models.CenterRatingSummary
import com.example.data.models.PartnerCenter
import com.example.data.models.PartnerSlot
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CenterDetailScreen(
    center: PartnerCenter,
    ratingSummary: CenterRatingSummary = CenterRatingSummary(),
    isSubmittingRating: Boolean = false,
    ratingFeedbackMessage: String? = null,
    isGuestMode: Boolean = false,
    onRequestSignIn: () -> Unit = {},
    onSubmitRating: (stars: Int, reviewText: String) -> Unit = { _, _ -> },
    onBookSlot: (PartnerSlot, String, String) -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier
) {
    var showBookingDialog by remember { mutableStateOf<PartnerSlot?>(null) }
    var showGuestSignInDialog by remember { mutableStateOf(false) }
    var studentName by remember { mutableStateOf("") }
    var studentPhone by remember { mutableStateOf("") }
    var selectedDateFilter by remember { mutableStateOf<String?>(null) }
    var showSlotDatePicker by remember { mutableStateOf(false) }

    val datePickerState = rememberDatePickerState(
        initialSelectedDateMillis = System.currentTimeMillis()
    )

    val filteredSlots = remember(center.slots, selectedDateFilter) {
        val date = selectedDateFilter
        if (date.isNullOrBlank()) center.slots
        else center.slots.filter { it.date == date }
    }

    val darkGreen = MaterialTheme.colorScheme.primary // Emerald Focus brand green

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = "Partner Center Details",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = Color.White
                    )
                },
                navigationIcon = {
                    IconButton(onClick = onBack, modifier = Modifier.testTag("center_detail_back_button")) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "Back",
                            tint = Color.White
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = darkGreen),
                modifier = Modifier.statusBarsPadding()
            )
        },
        containerColor = MaterialTheme.colorScheme.background,
        modifier = modifier.fillMaxSize().testTag("center_detail_screen")
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(horizontal = 20.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp)
        ) {
            // Center Profile Info Header
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = darkGreen),
                    elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(20.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = center.name,
                                    style = MaterialTheme.typography.titleLarge,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White
                                )
                                Spacer(modifier = Modifier.height(4.dp))
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(
                                        imageVector = Icons.Default.LocationOn,
                                        contentDescription = null,
                                        tint = Color.White.copy(alpha = 0.8f),
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Text(
                                        text = center.address,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = Color.White.copy(alpha = 0.85f)
                                    )
                                }
                            }

                            // Rating Badge
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = Color.White.copy(alpha = 0.18f)
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.Star,
                                        contentDescription = null,
                                        tint = Color(0xFFF2B968),
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Spacer(modifier = Modifier.width(4.dp))
                                    val displayedRating = if (ratingSummary.ratingCount > 0) {
                                        "${"%.1f".format(ratingSummary.averageStars)} (${ratingSummary.ratingCount})"
                                    } else {
                                        "${center.rating}"
                                    }
                                    Text(
                                        text = displayedRating,
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = Color.White
                                    )
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(16.dp))

                        Text(
                            text = center.description,
                            style = MaterialTheme.typography.bodyMedium,
                            color = Color.White.copy(alpha = 0.9f)
                        )

                        Spacer(modifier = Modifier.height(16.dp))
                        Divider(color = Color.White.copy(alpha = 0.2f))
                        Spacer(modifier = Modifier.height(16.dp))

                        // Contacts
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(16.dp)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(
                                    imageVector = Icons.Default.Phone,
                                    contentDescription = null,
                                    tint = Color.White,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = center.contactPhone,
                                    style = MaterialTheme.typography.bodySmall,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White
                                )
                            }

                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(
                                    imageVector = Icons.Default.Email,
                                    contentDescription = null,
                                    tint = Color.White,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = center.contactEmail,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = Color.White.copy(alpha = 0.85f)
                                )
                            }
                        }
                    }
                }
            }

            // Practice Test Disclaimer Banner
            item {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    color = Color(0xFFCDF4E0)
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Default.Info,
                            contentDescription = null,
                            tint = Color(0xFF1B8A5A),
                            modifier = Modifier.size(20.dp)
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                        Text(
                            text = "Practice Mock Test & Coaching Slots. Seats reserved via secure SSLCommerz payment.",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Medium,
                            color = Color(0xFF00341D)
                        )
                    }
                }
            }

            // Interactive Mapbox Mini-Map with Directions
            item {
                SingleCenterMapboxMap(center = center)
            }

            // Slots Header + Material 3 DatePicker Filter
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Available Practice Mock Slots",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onBackground
                        )

                        FilledTonalButton(
                            onClick = { showSlotDatePicker = true },
                            modifier = Modifier.testTag("center_detail_datepicker_button")
                        ) {
                            Icon(
                                imageVector = Icons.Default.CalendarMonth,
                                contentDescription = "Filter slots by calendar date",
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = selectedDateFilter ?: "Pick Date",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }

                    // Quick Date Filter Chips from Available Slots
                    val distinctDates = remember(center.slots) { center.slots.map { it.date }.distinct() }
                    if (distinctDates.isNotEmpty()) {
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            FilterChip(
                                selected = selectedDateFilter == null,
                                onClick = { selectedDateFilter = null },
                                label = { Text("All Dates (${center.slots.size})") },
                                modifier = Modifier.testTag("slot_filter_all_dates")
                            )
                            distinctDates.forEach { slotDate ->
                                FilterChip(
                                    selected = selectedDateFilter == slotDate,
                                    onClick = {
                                        selectedDateFilter = if (selectedDateFilter == slotDate) null else slotDate
                                    },
                                    label = { Text(slotDate) },
                                    modifier = Modifier.testTag("slot_filter_date_$slotDate")
                                )
                            }
                            if (selectedDateFilter != null && !distinctDates.contains(selectedDateFilter)) {
                                InputChip(
                                    selected = true,
                                    onClick = { selectedDateFilter = null },
                                    label = { Text(selectedDateFilter ?: "") },
                                    trailingIcon = {
                                        Icon(
                                            imageVector = Icons.Default.Clear,
                                            contentDescription = "Clear date filter",
                                            modifier = Modifier.size(14.dp)
                                        )
                                    }
                                )
                            }
                        }
                    }
                }
            }

            if (filteredSlots.isEmpty()) {
                item {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(20.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Text(
                                text = "No practice slots scheduled for $selectedDateFilter",
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.Bold
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            TextButton(onClick = { selectedDateFilter = null }) {
                                Text("Show All Available Slots")
                            }
                        }
                    }
                }
            } else {
                // Slot Cards List
                items(filteredSlots) { slot ->
                    SlotCard(
                        slot = slot,
                        onBookClick = {
                            if (isGuestMode) {
                                showGuestSignInDialog = true
                            } else {
                                showBookingDialog = slot
                            }
                        }
                    )
                }
            }

            // Interactive 1-5 Star Rating & Student Reviews
            item {
                CenterRatingReviewCard(
                    ratingSummary = ratingSummary,
                    isSubmittingRating = isSubmittingRating,
                    ratingFeedbackMessage = ratingFeedbackMessage,
                    isGuestMode = isGuestMode,
                    onRequestSignIn = onRequestSignIn,
                    onSubmitRating = onSubmitRating
                )
            }
        }
    }

    if (showSlotDatePicker) {
        DatePickerDialog(
            onDismissRequest = { showSlotDatePicker = false },
            confirmButton = {
                TextButton(
                    onClick = {
                        datePickerState.selectedDateMillis?.let { millis ->
                            val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
                                timeZone = TimeZone.getTimeZone("UTC")
                            }
                            selectedDateFilter = fmt.format(Date(millis))
                        }
                        showSlotDatePicker = false
                    },
                    modifier = Modifier.testTag("center_detail_datepicker_confirm")
                ) {
                    Text("Filter Slots", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showSlotDatePicker = false }) {
                    Text("Cancel")
                }
            }
        ) {
            DatePicker(
                state = datePickerState,
                title = {
                    Text(
                        text = "Filter Slots by Calendar Date",
                        modifier = Modifier.padding(start = 24.dp, top = 16.dp),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                }
            )
        }
    }

    // Student Info Modal before SSLCommerz Payment
    showBookingDialog?.let { slot ->
        AlertDialog(
            onDismissRequest = { showBookingDialog = null },
            icon = {
                Icon(
                    imageVector = Icons.Default.CalendarToday,
                    contentDescription = null,
                    tint = darkGreen
                )
            },
            title = {
                Text(
                    text = "Confirm Slot Booking",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
            },
            text = {
                Column(modifier = Modifier.fillMaxWidth()) {
                    Text(
                        text = slot.title,
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.Bold,
                        color = darkGreen
                    )
                    Text(
                        text = "${slot.date} | ${slot.time}",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color.Gray
                    )
                    Text(
                        text = "Price: ৳${slot.priceBdt.toInt()} BDT",
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary
                    )

                    Spacer(modifier = Modifier.height(16.dp))

                    OutlinedTextField(
                        value = studentName,
                        onValueChange = { studentName = it },
                        label = { Text("Student Full Name") },
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("booking_student_name_input")
                    )

                    Spacer(modifier = Modifier.height(10.dp))

                    OutlinedTextField(
                        value = studentPhone,
                        onValueChange = { studentPhone = it },
                        label = { Text("Phone Number for SMS Confirmation") },
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("booking_student_phone_input")
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val sSlot = slot
                        showBookingDialog = null
                        onBookSlot(sSlot, studentName, studentPhone)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = darkGreen),
                    modifier = Modifier.testTag("proceed_to_sslcommerz_button")
                ) {
                    Text("Proceed to SSLCommerz Payment")
                }
            },
            dismissButton = {
                TextButton(onClick = { showBookingDialog = null }) {
                    Text("Cancel")
                }
            }
        )
    }

    if (showGuestSignInDialog) {
        AlertDialog(
            onDismissRequest = { showGuestSignInDialog = false },
            icon = {
                Icon(
                    imageVector = Icons.Default.Info,
                    contentDescription = null,
                    tint = darkGreen
                )
            },
            title = {
                Text(
                    text = "Sign In Required to Book",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
            },
            text = {
                Text(
                    text = "You are currently browsing in Guest Mode. Sign in with Google or Phone to reserve and pay for partner center mock test slots.",
                    style = MaterialTheme.typography.bodyMedium
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showGuestSignInDialog = false
                        onRequestSignIn()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = darkGreen),
                    modifier = Modifier.testTag("guest_center_booking_signin_button")
                ) {
                    Text("Sign In")
                }
            },
            dismissButton = {
                TextButton(onClick = { showGuestSignInDialog = false }) {
                    Text("Continue Browsing")
                }
            }
        )
    }
}

@Composable
private fun SlotCard(
    slot: PartnerSlot,
    onBookClick: () -> Unit
) {
    val darkGreen = MaterialTheme.colorScheme.primary // Emerald Focus brand green

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("center_slot_card_${slot.slotId}"),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f)),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = if (slot.slotType == "PRACTICE_MOCK") darkGreen.copy(alpha = 0.12f) else Color(0xFF00658F).copy(alpha = 0.12f)
                ) {
                    Text(
                        text = if (slot.slotType == "PRACTICE_MOCK") "PRACTICE MOCK TEST" else "COACHING SESSION",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (slot.slotType == "PRACTICE_MOCK") darkGreen else Color(0xFF00658F),
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }

                Text(
                    text = "৳${slot.priceBdt.toInt()} BDT",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = darkGreen
                )
            }

            Spacer(modifier = Modifier.height(8.dp))

            Text(
                text = slot.title,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface
            )

            Spacer(modifier = Modifier.height(6.dp))

            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    imageVector = Icons.Default.CalendarToday,
                    contentDescription = null,
                    tint = Color.Gray,
                    modifier = Modifier.size(14.dp)
                )
                Spacer(modifier = Modifier.width(6.dp))
                Text(
                    text = "${slot.date} | ${slot.time}",
                    style = MaterialTheme.typography.bodySmall,
                    color = Color.Gray
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = if (slot.seatsRemaining > 3) Color(0xFFCDF4E0) else Color(0xFFFFDAD6)
                ) {
                    Text(
                        text = if (slot.seatsRemaining > 0) "${slot.seatsRemaining} of ${slot.capacity} Seats Available" else "FULLY BOOKED",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (slot.seatsRemaining > 3) Color(0xFF1B8A5A) else Color(0xFFBA1A1A),
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }

                Button(
                    onClick = onBookClick,
                    enabled = slot.seatsRemaining > 0,
                    colors = ButtonDefaults.buttonColors(containerColor = darkGreen),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.testTag("book_slot_button_${slot.slotId}")
                ) {
                    Text(
                        text = if (slot.seatsRemaining > 0) "Book Practice Slot" else "Sold Out",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
    }
}

@Composable
private fun CenterRatingReviewCard(
    ratingSummary: CenterRatingSummary,
    isSubmittingRating: Boolean,
    ratingFeedbackMessage: String?,
    isGuestMode: Boolean,
    onRequestSignIn: () -> Unit,
    onSubmitRating: (stars: Int, reviewText: String) -> Unit
) {
    var selectedStars by remember(ratingSummary.userRatingStars) {
        mutableIntStateOf(ratingSummary.userRatingStars ?: 5)
    }
    var reviewText by remember { mutableStateOf("") }

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("center_rating_card"),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = "Rate This Practice Center",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = if (ratingSummary.ratingCount > 0) {
                            "${"%.1f".format(ratingSummary.averageStars)} / 5.0 average across ${ratingSummary.ratingCount} student reviews"
                        } else {
                            "Share your mock test experience (1–5 stars)"
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            // Interactive Star Selector
            Row(
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                (1..5).forEach { starValue ->
                    IconButton(
                        onClick = { selectedStars = starValue },
                        modifier = Modifier.testTag("center_star_$starValue")
                    ) {
                        Icon(
                            imageVector = if (starValue <= selectedStars) Icons.Default.Star else Icons.Default.StarBorder,
                            contentDescription = "Rate $starValue stars",
                            tint = if (starValue <= selectedStars) Color(0xFFF2B968) else MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(28.dp)
                        )
                    }
                }
                Spacer(modifier = Modifier.width(6.dp))
                Text(
                    text = "$selectedStars / 5",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary
                )
            }

            OutlinedTextField(
                value = reviewText,
                onValueChange = { reviewText = it },
                label = { Text("Student Review (Optional)") },
                placeholder = { Text("Quiet exam room, clear headphones, helpful invigilators...") },
                maxLines = 3,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().testTag("center_review_input")
            )

            if (ratingFeedbackMessage != null) {
                Text(
                    text = ratingFeedbackMessage,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.SemiBold
                )
            }

            if (isGuestMode) {
                OutlinedButton(
                    onClick = onRequestSignIn,
                    modifier = Modifier.fillMaxWidth().testTag("center_rating_signin_button")
                ) {
                    Text("Sign In to Submit Star Rating")
                }
            } else {
                Button(
                    onClick = {
                        val comment = reviewText
                        reviewText = ""
                        onSubmitRating(selectedStars, comment)
                    },
                    enabled = !isSubmittingRating,
                    modifier = Modifier.fillMaxWidth().testTag("center_rating_submit_button")
                ) {
                    if (isSubmittingRating) {
                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = Color.White)
                        Spacer(modifier = Modifier.width(8.dp))
                    }
                    Text(
                        text = if (ratingSummary.userRatingStars != null) "Update My Rating" else "Submit Rating",
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            if (ratingSummary.reviews.isNotEmpty()) {
                HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))
                Text(
                    text = "RECENT STUDENT REVIEWS",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary
                )
                ratingSummary.reviews.take(5).forEach { rev ->
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = rev.authorName,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold
                                )
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    repeat(rev.stars) {
                                        Icon(
                                            imageVector = Icons.Default.Star,
                                            contentDescription = null,
                                            tint = Color(0xFFF2B968),
                                            modifier = Modifier.size(14.dp)
                                        )
                                    }
                                }
                            }
                            if (rev.reviewText.isNotBlank()) {
                                Text(
                                    text = rev.reviewText,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
