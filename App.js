import { View, Text, StyleSheet } from "react-native";

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>🌞 Solar Flare Alert App</Text>
      <Text style={styles.status}>Status: 🟡 Medium Risk</Text>
      <Text style={styles.desc}>
        AI/ML Based Solar Flare Monitoring System
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0B3D91",
    justifyContent: "center",
    alignItems: "center",
  },
  title: {
    fontSize: 26,
    color: "white",
    fontWeight: "bold",
  },
  status: {
    marginTop: 20,
    fontSize: 18,
    color: "#FFD700",
  },
  desc: {
    marginTop: 10,
    fontSize: 14,
    color: "white",
  },
});
