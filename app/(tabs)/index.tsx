import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '../../utils/supabase';

type Coordinates = {
  latitude: number;
  longitude: number;
};

export default function Index() {
  const [image, setImage] = useState<string | null>(null);
  const [location, setLocation] = useState<Coordinates | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);

  // 📍 Get current geolocation
  const getLocation = async (): Promise<Coordinates | null> => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'Location access is required to tag your photo.');
      return null;
    }
    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return {
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
    };
  };

  // 📷 Open Camera and get location simultaneously
  const openCamera = async () => {
    const camPermission = await ImagePicker.requestCameraPermissionsAsync();
    if (!camPermission.granted) {
      Alert.alert('Permission Denied', 'Camera access is required!');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
      setUploadedUrl(null);
      const coords = await getLocation();
      if (coords) setLocation(coords);
    }
  };

  // 🖼 Open Gallery
  const openGallery = async () => {
    const libPermission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!libPermission.granted) {
      Alert.alert('Permission Denied', 'Gallery access is required!');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
      setUploadedUrl(null);
      const coords = await getLocation();
      if (coords) setLocation(coords);
    }
  };

  // ☁️ Upload photo to Supabase Storage + save metadata to database
  const uploadToSupabase = async () => {
    if (!image) {
      Alert.alert('No Image', 'Please take or select a photo first.');
      return;
    }
    if (!location) {
      Alert.alert('No Location', 'Could not retrieve location. Please try again.');
      return;
    }

    setUploading(true);
    try {
      // 1. Read image as base64
      const response = await fetch(image);
      const blob = await response.blob();
      const fileName = `photo-${Date.now()}.jpeg`;

      // 2. Convert blob to ArrayBuffer for Supabase upload
      const arrayBuffer = await new Response(blob).arrayBuffer();

      // 3. Upload file to Supabase Storage (bucket: image, folder: camera)
      const { data: storageData, error: storageError } = await supabase.storage
        .from('image')
        .upload(`camera/${fileName}`, arrayBuffer, {
          contentType: 'image/jpeg',
          upsert: false,
        });

      if (storageError) throw storageError;

      // 4. Get public URL
      const { data: urlData } = supabase.storage
        .from('image')
        .getPublicUrl(`camera/${fileName}`);

      const publicUrl = urlData.publicUrl;

      // 5. Save metadata (latitude, longitude, image_url) to "photo" table
      const { error: dbError } = await supabase.from('photo').insert([
        {
          latitude: location.latitude.toString(),
          longitude: location.longitude.toString(),
          image_url: publicUrl,
        },
      ]);

      if (dbError) throw dbError;

      setUploadedUrl(publicUrl);
      Alert.alert('Success! ✅', 'Photo and geolocation saved to Supabase.');

    } catch (error: any) {
      console.error('Upload error:', error);
      Alert.alert('Upload Failed', error?.message ?? 'An unknown error occurred.');
    } finally {
      setUploading(false);
    }
  };

  const resetAll = () => {
    setImage(null);
    setLocation(null);
    setUploadedUrl(null);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>📸 Camera + Geolocation</Text>
      <Text style={styles.subtitle}>Devin Nathanael · 00000103231</Text>

      {/* Action Buttons */}
      <View style={styles.buttonRow}>
        <TouchableOpacity style={styles.btn} onPress={openCamera}>
          <Text style={styles.btnText}>📷 Camera</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={openGallery}>
          <Text style={styles.btnText}>🖼 Gallery</Text>
        </TouchableOpacity>
      </View>

      {/* Preview Image */}
      {image && (
        <View style={styles.previewCard}>
          <Image source={{ uri: image }} style={styles.image} />

          {/* Location Info */}
          {location ? (
            <View style={styles.locationBox}>
              <Text style={styles.locationTitle}>📍 Geolocation</Text>
              <Text style={styles.locationText}>Latitude: {location.latitude.toFixed(7)}</Text>
              <Text style={styles.locationText}>Longitude: {location.longitude.toFixed(7)}</Text>
            </View>
          ) : (
            <Text style={styles.loadingText}>⏳ Fetching location...</Text>
          )}

          {/* Upload Button */}
          {!uploadedUrl && (
            <TouchableOpacity
              style={[styles.btn, styles.btnUpload, uploading && styles.btnDisabled]}
              onPress={uploadToSupabase}
              disabled={uploading}
            >
              {uploading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.btnText}>☁️ Save to Supabase</Text>
              )}
            </TouchableOpacity>
          )}

          {/* Success Message */}
          {uploadedUrl && (
            <View style={styles.successBox}>
              <Text style={styles.successText}>✅ Uploaded successfully!</Text>
              <Text style={styles.urlText} numberOfLines={2}>{uploadedUrl}</Text>
            </View>
          )}

          {/* Reset */}
          <TouchableOpacity style={[styles.btn, styles.btnReset]} onPress={resetAll}>
            <Text style={styles.btnText}>🔄 Reset</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#f0f4ff',
    paddingTop: 60,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1e2d5a',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: '#7a8eab',
    marginBottom: 28,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  btn: {
    backgroundColor: '#4361ee',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    minWidth: 130,
  },
  btnSecondary: {
    backgroundColor: '#7209b7',
  },
  btnUpload: {
    backgroundColor: '#2dc653',
    marginTop: 16,
    width: '100%',
  },
  btnReset: {
    backgroundColor: '#ef233c',
    marginTop: 10,
    width: '100%',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  btnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 15,
  },
  previewCard: {
    width: '100%',
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
  },
  image: {
    width: '100%',
    height: 260,
    borderRadius: 14,
    marginBottom: 16,
  },
  locationBox: {
    width: '100%',
    backgroundColor: '#eef2ff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 4,
  },
  locationTitle: {
    fontWeight: '700',
    fontSize: 15,
    color: '#1e2d5a',
    marginBottom: 6,
  },
  locationText: {
    color: '#3a4a6b',
    fontSize: 13,
    lineHeight: 20,
  },
  loadingText: {
    color: '#7a8eab',
    marginBottom: 8,
  },
  successBox: {
    width: '100%',
    backgroundColor: '#d1fae5',
    borderRadius: 12,
    padding: 14,
    marginTop: 12,
    alignItems: 'center',
  },
  successText: {
    fontWeight: '700',
    color: '#065f46',
    fontSize: 15,
    marginBottom: 4,
  },
  urlText: {
    fontSize: 11,
    color: '#047857',
    textAlign: 'center',
  },
});
